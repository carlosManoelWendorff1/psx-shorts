import * as THREE from 'three';
import type { ImpactsDef } from '../../episodes/schema';
import { ImpactsAction, impactTimes, type Event } from '../actions';
import { box } from '../models';
import { hash1 } from '../rng';
import type { Hole } from '../env/terrain';
import type { BuildCtx, Entity, Frame } from './types';

const CHUNKS = 18;
const SMOKE = 6;
const LIFE = 2.6;

/** Tempo para a cratera abrir depois da explosão (s). */
const OPEN = 0.12;

/**
 * Explosões (morteiro/artilharia): clarão, terra voando, fumaça subindo, cratera de verdade no terreno
 * (buraco do sistema env/terrain, com borda levantada) e tremor de câmera. Na água: respingo em vez de cratera.
 * O lugar de cada explosão é decidido no primeiro quadro em que ela acontece e fica fixo
 * (alvo fixo [x,y,z] = sempre igual; alvo em âncora que anda = vale a posição naquele quadro).
 */
export class Impacts implements Entity {
  readonly id: string;
  private readonly events: Event[];
  private readonly flash: THREE.InstancedMesh;
  private readonly dirt: THREE.InstancedMesh;
  private readonly smoke: THREE.InstancedMesh;
  private readonly holes: Hole[];
  private readonly spots: (THREE.Vector3 | null)[];
  private readonly wet: boolean[];
  private readonly light = new THREE.PointLight('#ffb060', 0, 60, 1);
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();

  constructor(private readonly def: ImpactsDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    this.events = impactTimes(ctx.tl, def.id);
    const n = def.pool;
    this.flash = this.inst(new THREE.IcosahedronGeometry(1, 0), ctx.mats.basic({ color: '#ffd27a', fog: false }), n);
    this.dirt = this.inst(box(0.5, 0.5, 0.5), ctx.mats.lambert({ color: '#3d2f1f' }), n * CHUNKS);
    this.smoke = this.inst(box(1, 1, 1), ctx.mats.lambert({ color: '#2b2b2b' }), n * SMOKE);
    this.holes = this.events.map((ev) =>
      ctx.terrain.addHole({ x: 0, z: 0, radius: 1.9, depth: 0.85, kind: 'crater', digFx: false, progress: (t) => (t < ev.t ? 0 : Math.min(1, (t - ev.t) / OPEN)) }, false),
    );
    this.spots = this.events.map(() => null);
    this.wet = this.events.map(() => false);
    ctx.scene.add(this.light);
  }

  private inst(geo: THREE.BufferGeometry, mat: THREE.Material, n: number) {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    this.ctx.scene.add(m);
    return m;
  }

  /** Onde a explosão `idx` caiu (decidido uma vez e guardado). */
  private spot(idx: number, f: Frame): THREE.Vector3 {
    let p = this.spots[idx];
    if (!p) {
      p = this.where(this.events[idx], f).clone();
      p.y = this.ctx.terrain.baseAt(p.x, p.z); // chão antes de qualquer buraco
      this.spots[idx] = p;
      if (this.ctx.env.isWater(p.x, p.z)) {
        this.wet[idx] = true;
        p.y = this.ctx.env.waterY;
        this.ctx.env.splash(p.x, p.z, this.events[idx].t, 2.2, `${this.id}#${idx}`);
      } else this.ctx.terrain.place(this.holes[idx], p.x, p.z);
    }
    return p;
  }

  private where(ev: Event, f: Frame): THREE.Vector3 {
    const a = ImpactsAction.parse(f.tl.beats[ev.beat].actions[this.id]);
    const c = f.resolve(a.target);
    const x = c.x + (hash1(ev.seed) - 0.5) * a.spread * 2;
    const z = c.z + (hash1(ev.seed + 7) - 0.5) * a.spread;
    return this.p.set(x, this.ctx.heightAt(x, z), z);
  }

  update(f: Frame): void {
    const zero = this.m4.clone().makeScale(0, 0, 0);
    let slot = 0;
    let light = 0;
    const hideRange = (m: THREE.InstancedMesh, from: number, to: number) => { for (let i = from; i < to; i++) m.setMatrixAt(i, zero); };

    this.events.forEach((ev, idx) => {
      const age = f.t - ev.t;
      // A cratera (buraco no terreno) fica para sempre depois da explosão.
      if (age < 0) return;
      const c = this.spot(idx, f);
      if (age > LIFE || slot >= this.def.pool) return;
      const i = slot++;
      const wet = this.wet[idx];
      // Onda de choque: o mato em volta deita.
      if (age < 1.2) this.ctx.env.disturb(c.x, c.z, 2.5 * (1 - age / 1.2), 7);

      const fs = age < 0.25 ? 1.2 + age * 14 : 0;
      this.m4.compose(this.v.set(c.x, c.y + 1, c.z), this.q.identity(), this.s.set(fs, fs * 0.8, fs));
      this.flash.setMatrixAt(i, this.m4);
      light += Math.max(0, 1 - age * 2.5);

      for (let k = 0; k < CHUNKS; k++) {
        const sd = ev.seed * 97 + k;
        const vx = (hash1(sd) - 0.5) * 14, vz = (hash1(sd + 1) - 0.5) * 14, vy = 8 + hash1(sd + 2) * 12;
        const y = Math.max(0, vy * age - 12 * age * age);
        const landed = y === 0 && age > 0.2;
        const sc = wet ? 0 : (landed ? 0.6 : 1) * (0.5 + hash1(sd + 3));
        this.e.set(age * 9 * hash1(sd + 4), age * 7, 0);
        this.m4.compose(this.v.set(c.x + vx * Math.min(age, 1.2), c.y + y, c.z + vz * Math.min(age, 1.2)), this.q.setFromEuler(this.e), this.s.set(sc, sc, sc));
        this.dirt.setMatrixAt(i * CHUNKS + k, this.m4);
      }
      for (let k = 0; k < SMOKE; k++) {
        const sd = ev.seed * 53 + k;
        const g = (0.8 + age * 1.6) * (0.7 + hash1(sd) * 0.6) * (age > LIFE - 0.6 ? (LIFE - age) / 0.6 : 1);
        this.m4.compose(
          this.v.set(c.x + (hash1(sd + 1) - 0.5) * 3, c.y + 1 + age * (2 + hash1(sd + 2) * 2), c.z + (hash1(sd + 3) - 0.5) * 3),
          this.q.identity(),
          this.s.set(g, g, g),
        );
        this.smoke.setMatrixAt(i * SMOKE + k, this.m4);
      }
      if (age < 0.6) {
        f.shake += 0.5 * (1 - age / 0.6);
        this.light.position.set(c.x, c.y + 3, c.z);
      }
    });
    hideRange(this.flash, slot, this.def.pool);
    hideRange(this.dirt, slot * CHUNKS, this.def.pool * CHUNKS);
    hideRange(this.smoke, slot * SMOKE, this.def.pool * SMOKE);
    this.light.intensity = light * 60;
    for (const m of [this.flash, this.dirt, this.smoke]) m.instanceMatrix.needsUpdate = true;
  }
}
