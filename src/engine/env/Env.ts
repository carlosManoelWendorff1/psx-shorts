import * as THREE from 'three';
import type { ArmyDef, Episode, SquadDef } from '../../episodes/schema';
import { ArmyAction, SquadAction } from '../actions';
import type { PsxMaterials } from '../psx/materials';
import { hash1, hashString } from '../rng';
import { easings, sampleRange, type Timeline } from '../timeline';
import type { Entity, Frame } from '../entities/types';
import { MAX_DISTURB, type GroundFx } from './shaders';
import { IslandShape } from './islandShape';

/**
 * Interação com o ambiente (E8): mato balançando quando alguém passa, poeira dos passos e respingos na água.
 *
 * API para as entidades (via `ctx.env`), sempre chamada dentro de `update(f)`:
 *  - `env.actor(id, x, z, vx, vz)`  — "tem alguém aqui andando a (vx, vz) m/s": dobra o mato, levanta poeira
 *                                     no chão seco e faz ondas/respingos se estiver na água. Quem chamar isso
 *                                     para o próprio `id` deixa de ser coletado automaticamente.
 *  - `env.disturb(x, z, força, raio)` — só mexe no mato (ex.: onda de choque de explosão, animal passando).
 *  - `env.splash(x, z, t0, tamanho)`  — respingo grande num instante (ex.: algo caindo no rio).
 *  - `env.isWater(x, z)`
 *
 * Sem ninguém chamar nada, o Env já coleta sozinho os membros de esquadrões (`squad`) e os soldados de
 * exércitos pequenos (até 16, ex.: patrulhas e guardas), com a velocidade tirada do roteiro (determinística).
 */
export class Env {
  private readonly disturbs: THREE.Vector4[] = [];
  private readonly actors: { x: number; z: number; vx: number; vz: number; seed: number }[] = [];
  private readonly reported = new Set<string>();
  private readonly splashes: { x: number; z: number; t0: number; size: number; key: string }[] = [];
  private readonly splashKeys = new Set<string>();
  private readonly dust: THREE.InstancedMesh;
  private readonly rings: THREE.InstancedMesh;
  private readonly drops: THREE.InstancedMesh;
  private readonly dustAmount: number;
  private readonly squads: { def: SquadDef; starts: THREE.Vector2[] }[] = [];
  private readonly armies: ArmyDef[] = [];
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly col = new THREE.Color();
  private t = 0;
  /** Ilha (`world.island`): o mar em volta conta como água (mesma forma do `World`). */
  private readonly island?: IslandShape;

  constructor(
    scene: THREE.Scene,
    mats: PsxMaterials,
    private readonly world: Episode['world'],
    private readonly tl: Timeline,
    entities: Episode['entities'],
    private readonly fx: GroundFx,
    private readonly heightAt: (x: number, z: number) => number,
  ) {
    if (world.island) this.island = new IslandShape(world.island, world.seed);
    const dustColor = { grass: '#6b5a40', dirt: '#8a7458', snow: '#e8ecef', sand: '#c4ae7c', ash: '#77746e' }[world.ground];
    this.dustAmount = { grass: 0.45, dirt: 1, snow: 0.8, sand: 1.15, ash: 1 }[world.ground];
    this.dust = this.inst(scene, new THREE.BoxGeometry(1, 1, 1), mats.basic({ color: dustColor, transparent: true, opacity: 0.4 }), 160);
    // Ondas: anel fino com mistura aditiva; a cor de cada anel vai a preto (= some) conforme abre.
    const ringMat = mats.basic({ color: '#ffffff', transparent: true, opacity: 1 });
    ringMat.blending = THREE.AdditiveBlending;
    this.rings = this.inst(scene, new THREE.RingGeometry(0.9, 1, 16).rotateX(-Math.PI / 2), ringMat, 120);
    for (let i = 0; i < this.rings.count; i++) this.rings.setColorAt(i, this.col.setScalar(0));
    this.drops = this.inst(scene, new THREE.BoxGeometry(1, 1, 1), mats.basic({ color: '#e4ece8', transparent: true, opacity: 0.75 }), 240);
    for (const d of entities) {
      if (d.kind === 'squad') this.squads.push({ def: d, starts: squadStarts(d, tl) });
      if (d.kind === 'army' && (d.spots?.length ?? d.cols * d.rows) <= 16) this.armies.push(d);
    }
  }

  private inst(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material, n: number) {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    m.renderOrder = 2;
    (mat as THREE.MeshBasicMaterial).depthWrite = false;
    scene.add(m);
    return m;
  }

  isWater(x: number, z: number): boolean {
    if (this.island?.isSea(x, z)) return true;
    const r = this.world.river;
    return !!r && Math.abs(z - r.z) < r.width / 2 - 0.3 && Math.abs(x) < this.world.size / 2;
  }

  /** Nível da água (o rio fica um pouco acima do chão). */
  get waterY(): number {
    return 0.06;
  }

  /** Começo do quadro: limpa o que foi registrado no quadro anterior. */
  begin(t: number): void {
    this.t = t;
    this.disturbs.length = 0;
    this.actors.length = 0;
    this.reported.clear();
  }

  disturb(x: number, z: number, strength = 1, radius = 1.6): void {
    this.disturbs.push(new THREE.Vector4(x, z, strength, radius));
  }

  actor(id: string, x: number, z: number, vx = 0, vz = 0): void {
    this.reported.add(id.split('.')[0]);
    const speed = Math.hypot(vx, vz);
    this.disturb(x, z, speed > 0.3 ? 1 : 0.35, speed > 0.3 ? 1.8 : 1.1);
    this.actors.push({ x, z, vx, vz, seed: hashString(id) % 1000 });
  }

  splash(x: number, z: number, t0: number, size = 1, key = `${x.toFixed(1)},${z.toFixed(1)},${t0.toFixed(2)}`): void {
    if (this.splashKeys.has(key)) return;
    this.splashKeys.add(key);
    this.splashes.push({ x, z, t0, size, key });
  }

  /** Fim do quadro (depois das entidades): coleta automática, uniforms do mato e partículas. */
  update(f: Frame, entities: Map<string, Entity>): void {
    this.collect(f, entities);
    const t = this.t;
    // Mato: os mais fortes primeiro, até o limite do shader.
    this.disturbs.sort((a, b) => b.z - a.z);
    const n = Math.min(MAX_DISTURB, this.disturbs.length);
    for (let i = 0; i < n; i++) this.fx.uDist.value[i].copy(this.disturbs[i]);
    this.fx.uDistN.value = n;
    this.fx.uEnvTime.value = t;

    let nd = 0, nr = 0, np = 0;
    const put = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, rot = 0) => {
      this.q.setFromAxisAngle(this.v.set(0, 1, 0), rot);
      this.m4.compose(this.v.set(x, y, z), this.q, this.s.set(sx, sy, sz));
      m.setMatrixAt(i, this.m4);
    };
    const wy = this.waterY + 0.02;
    const ring = (x: number, z: number, r: number, fade: number) => {
      if (nr >= this.rings.count) return;
      this.rings.setColorAt(nr, this.col.setRGB(0.3, 0.33, 0.32).multiplyScalar(Math.max(0, fade)));
      put(this.rings, nr++, x, wy, z, r);
    };

    for (const a of this.actors) {
      const speed = Math.hypot(a.vx, a.vz);
      const inWater = this.isWater(a.x, a.z);
      if (inWater) {
        // Ondas em volta das pernas (mais rápidas andando).
        for (let k = 0; k < 3; k++) {
          const ph = (t * (speed > 0.3 ? 1.3 : 0.6) + k / 3 + a.seed * 0.013) % 1;
          const r = 0.35 + ph * (speed > 0.3 ? 1.6 : 1.0);
          ring(a.x - a.vx * ph * 0.5, a.z - a.vz * ph * 0.5, r, 1 - ph);
        }
        if (speed > 0.3) {
          // Respingos das passadas.
          for (let k = 0; k < 5 && np < this.drops.count; k++) {
            const ph = (t * 2.2 + k / 5 + a.seed * 0.07) % 1;
            const sd = a.seed + k * 7 + Math.floor(t * 2.2 + k / 5) * 31;
            const ox = (hash1(sd) - 0.5) * 0.7, oz = (hash1(sd + 1) - 0.5) * 0.7;
            put(this.drops, np++, a.x + ox, wy + 4 * 0.45 * ph * (1 - ph), a.z + oz, 0.06 * (1 - ph * 0.5));
          }
          // Acabou de entrar na água? Respingo maior (procura onde estava há pouco).
          for (let dt = 0.1; dt <= 0.8; dt += 0.1) {
            if (!this.isWater(a.x - a.vx * dt, a.z - a.vz * dt)) {
              this.burst(a.x, a.z, dt, 0.7, a.seed, (x, y, z, sc) => np < this.drops.count && (put(this.drops, np++, x, y, z, sc), true));
              break;
            }
          }
        }
        continue;
      }
      if (speed < 0.4 || this.dustAmount <= 0) continue;
      // Poeira dos passos: nuvenzinhas que ficam para trás e somem.
      const px = -a.vz / speed, pz = a.vx / speed;
      const rate = 1.2 + speed * 0.6;
      for (let k = 0; k < 4 && nd < this.dust.count; k++) {
        const ph = (t * rate * 0.5 + k / 4 + a.seed * 0.031) % 1;
        const life = 0.9 * ph;
        const side = k % 2 ? 0.14 : -0.14;
        const x = a.x - a.vx * life + px * side, z = a.z - a.vz * life + pz * side;
        const sc = (0.1 + life * 0.45) * this.dustAmount * Math.sqrt(1 - ph) * Math.min(1, speed / 1.5);
        put(this.dust, nd++, x, this.heightAt(x, z) + 0.05 + life * 0.3, z, sc, sc * 0.7, sc, ph * 2);
      }
    }

    // Respingos agendados (algo caiu na água).
    for (const sp of this.splashes) {
      const age = t - sp.t0;
      if (age < 0 || age > 2.2) continue;
      for (let k = 0; k < 4; k++) {
        const a = age - k * 0.28;
        if (a < 0 || a > 1.6) continue;
        ring(sp.x, sp.z, sp.size * (0.5 + a * 2.2), 1.6 * (1 - a / 1.6));
      }
      this.burst(sp.x, sp.z, age, sp.size, hashString(sp.key), (x, y, z, sc) => np < this.drops.count && (put(this.drops, np++, x, y, z, sc), true));
    }

    this.m4.makeScale(0, 0, 0);
    for (let i = nd; i < this.dust.count; i++) this.dust.setMatrixAt(i, this.m4);
    for (let i = nr; i < this.rings.count; i++) this.rings.setMatrixAt(i, this.m4);
    for (let i = np; i < this.drops.count; i++) this.drops.setMatrixAt(i, this.m4);
    for (const m of [this.dust, this.rings, this.drops]) m.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }

  /** Coroa de gotas subindo e caindo de volta na água. */
  private burst(x: number, z: number, age: number, size: number, seed: number, emit: (x: number, y: number, z: number, sc: number) => boolean): void {
    if (age > 1.4) return;
    const count = Math.round(10 + size * 8);
    for (let k = 0; k < count; k++) {
      const sd = seed * 13 + k;
      const a = hash1(sd) * Math.PI * 2, sp = (0.8 + hash1(sd + 1) * 1.6) * size;
      const vy = (2.5 + hash1(sd + 2) * 3) * Math.sqrt(size);
      const y = vy * age - 4.9 * age * age;
      if (y < 0 && age > 0.05) continue;
      if (!emit(x + Math.cos(a) * sp * age, this.waterY + Math.max(0, y), z + Math.sin(a) * sp * age, (0.07 + hash1(sd + 3) * 0.08) * Math.sqrt(size))) return;
    }
  }

  /** Esquadrões e exércitos pequenos entram sozinhos como "atores" (se não se registraram neste quadro). */
  private collect(f: Frame, entities: Map<string, Entity>): void {
    for (const { def, starts } of this.squads) {
      if (this.reported.has(def.id)) continue;
      const e = entities.get(def.id);
      const a = SquadAction.parse(f.tl.action(def.id, f.t));
      if (!e?.anchor || (a.hidden ?? def.defaultHidden)) continue;
      const h = 0.05;
      const p0 = squadOffset(def, starts, this.tl, f.t - h), p1 = squadOffset(def, starts, this.tl, f.t + h);
      const vx = (p1.x - p0.x) / (2 * h), vz = (p1.y - p0.y) / (2 * h);
      def.members.forEach((_, i) => {
        const p = e.anchor!(`m${i}`, f);
        if (p) this.actor(`${def.id}.m${i}`, p.x, p.z, vx, vz);
      });
      this.reported.delete(def.id);
    }
    for (const def of this.armies) {
      if (this.reported.has(def.id)) continue;
      const e = entities.get(def.id);
      const a = ArmyAction.parse(f.tl.action(def.id, f.t));
      if (!e?.anchor || a.hidden) continue;
      const n = def.spots?.length ?? def.cols * def.rows;
      for (let i = 0; i < n; i++) {
        const p = e.anchor(`u${i}`, f);
        if (!p) continue;
        // Caído (o ponto do peito está perto do chão): não anda mais.
        const down = p.y - this.heightAt(p.x, p.z) < 0.7;
        this.actor(`${def.id}.u${i}`, p.x, p.z, 0, down ? 0 : a.speed);
      }
      this.reported.delete(def.id);
    }
  }
}

/** Deslocamento acumulado do esquadrão no início de cada beat (mesma conta do Squad). */
function squadStarts(def: SquadDef, tl: Timeline): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  let start = new THREE.Vector2();
  for (const b of tl.beats) {
    out.push(start.clone());
    const a = SquadAction.parse(b.actions[def.id] ?? {});
    start = start.clone().add(new THREE.Vector2(a.move?.[0] ?? 0, a.move?.[1] ?? 0));
  }
  return out;
}

function squadOffset(def: SquadDef, starts: THREE.Vector2[], tl: Timeline, t: number): THREE.Vector2 {
  const { beat, k } = tl.at(t);
  const a = SquadAction.parse(beat.actions[def.id] ?? {});
  const e = easings.inOut(k);
  const adv = sampleRange(a.advance, k);
  return new THREE.Vector2(
    starts[beat.index].x + (a.move?.[0] ?? 0) * e + Math.sin(def.facing) * adv,
    starts[beat.index].y + (a.move?.[1] ?? 0) * e + Math.cos(def.facing) * adv,
  );
}
