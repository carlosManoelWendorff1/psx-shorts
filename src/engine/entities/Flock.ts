import * as THREE from 'three';
import type { FlockDef } from '../../episodes/schema';
import { FlockAction } from '../actions';
import { box, merge } from '../models';
import { tex } from '../psx/textures';
import { hash1, hashString, Rng } from '../rng';
import type { BuildCtx, Entity, Frame } from './types';

const STEP = 1 / 30;
const G = 9.8;

interface Bird {
  /** Posição inicial. */
  hx: number;
  hz: number;
  ph: number;
  /** Raio próprio em volta do alvo (cada um para num lugar). */
  ring: number;
  ang: number;
  /** Arremessado: instante, velocidade e giro. */
  flungAt: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  /** Na pilha: instante em que pulou e o lugar (relativo ao centro da pilha). */
  piledAt: number;
  px: number;
  py: number;
  pz: number;
  pcx: number;
  pcz: number;
}

/**
 * Bando de bichos instanciado (comédia): hoje, gansos. Centenas em poucas chamadas de desenho.
 * - `to` [x, z]: o bando corre até o alvo e o cerca (cada um para num raio próprio), olhando para ele.
 * - `fling`: quem está perto de `from` sai voando para o alto girando (tapa/chute), `rate` por segundo. Não volta.
 * - `pile`: um a um, pulam em cima do alvo e formam um monte (soterram), `rate` por segundo.
 * Tudo pré-calculado por passo: `update(t)` depende só de t.
 */
export class Flock implements Entity {
  readonly id: string;
  private readonly birds: Bird[] = [];
  private readonly parts: THREE.InstancedMesh[];
  private readonly wings: THREE.InstancedMesh;
  /** Posição no chão de cada ave por passo (x, z intercalados). */
  private readonly pos: Float32Array[];
  private readonly steps: number;
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly v = new THREE.Vector3();
  private readonly s: THREE.Vector3;
  private readonly wl = new THREE.Matrix4();
  private alive = 0;

  constructor(private readonly def: FlockDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    const m = ctx.mats;
    const rng = new Rng(hashString(def.id) + def.seed);
    const [x0, x1, z0, z1] = def.area;
    for (let i = 0; i < def.count; i++)
      this.birds.push({ hx: rng.range(x0, x1), hz: rng.range(z0, z1), ph: rng.next() * 6.28, ring: 0, ang: 0, flungAt: Infinity, vx: 0, vy: 0, vz: 0, spin: 0, piledAt: Infinity, px: 0, py: 0, pz: 0, pcx: 0, pcz: 0 });
    // Ganso rígido (corpo, pescoço+cabeça, bico, pernas, olhos), olhando para +z, pés em y = 0.
    const white = m.lambert({ map: tex.hood('#ecebe4') });
    const orange = m.lambert({ color: '#e8862a' });
    const geos: [THREE.BufferGeometry, THREE.Material][] = [
      [merge([box(0.46, 0.4, 0.72, 0, 0.48, 0), box(0.36, 0.3, 0.25, 0, 0.52, -0.42), box(0.16, 0.5, 0.16, 0, 0.85, 0.36), box(0.22, 0.2, 0.28, 0, 1.12, 0.42)]), white],
      [merge([box(0.13, 0.06, 0.24, 0, 1.1, 0.66), box(0.06, 0.32, 0.06, -0.12, 0.16, 0.02), box(0.06, 0.32, 0.06, 0.12, 0.16, 0.02), box(0.18, 0.03, 0.2, -0.12, 0.01, 0.09), box(0.18, 0.03, 0.2, 0.12, 0.01, 0.09)]), orange],
      [merge([box(0.09, 0.1, 0.03, -0.06, 1.17, 0.57), box(0.09, 0.1, 0.03, 0.06, 1.17, 0.57)]), m.basic({ color: '#f2efe6' })],
      [merge([box(0.045, 0.055, 0.03, -0.055, 1.16, 0.585), box(0.045, 0.055, 0.03, 0.055, 1.16, 0.585), box(0.11, 0.025, 0.03, -0.065, 1.24, 0.57).rotateZ(0.45), box(0.11, 0.025, 0.03, 0.065, 1.24, 0.57).rotateZ(-0.45)]), m.basic({ color: '#111111' })],
    ];
    this.parts = geos.map(([g, mat]) => this.instanced(g, mat, def.count));
    // Asas: uma geometria por lado (pivô no ombro), batem quando voa.
    this.wings = this.instanced(box(0.06, 0.26, 0.6, 0, 0, -0.2), white, def.count * 2);
    this.s = new THREE.Vector3(def.scale, def.scale, def.scale);

    // ---- simulação por passo ----
    this.steps = Math.ceil(ctx.tl.duration / STEP) + 2;
    this.pos = this.birds.map(() => new Float32Array(this.steps * 2));
    const cur = this.birds.map((b) => [b.hx, b.hz]);
    let accF = 0, accP = 0, piled = 0;
    let lastTo: [number, number] | undefined;
    this.birds.forEach((b, i) => { b.ring = 0.9 + hash1(i * 3.3 + 1) * 3.2; b.ang = hash1(i * 7.1 + 2) * Math.PI * 2; });
    for (let k = 0; k < this.steps; k++) {
      const t = k * STEP;
      const a = FlockAction.parse(ctx.tl.action(def.id, t));
      const free = (b: Bird) => b.flungAt > t && b.piledAt > t;
      if (a.to) {
        lastTo = a.to;
        this.birds.forEach((b, i) => {
          if (!free(b)) return;
          // Ponto do cerco: na direção de onde veio, mais um ângulo próprio (espalha em volta).
          const dx0 = cur[i][0] - a.to![0], dz0 = cur[i][1] - a.to![1];
          const base = Math.atan2(dx0, dz0) * 0.7 + b.ang * 0.3;
          const tx = a.to![0] + Math.sin(base) * b.ring, tz = a.to![1] + Math.cos(base) * b.ring;
          const dx = tx - cur[i][0], dz = tz - cur[i][1], d = Math.hypot(dx, dz);
          const st = Math.min(d, a.speed * STEP);
          if (d > 0.01) { cur[i][0] += (dx / d) * st; cur[i][1] += (dz / d) * st; }
        });
      }
      if (a.fling) {
        accF = Math.min(2, accF + a.fling.rate * STEP);
        while (accF >= 1) {
          let best = -1, bd = a.fling.reach;
          this.birds.forEach((b, i) => {
            if (!free(b)) return;
            const d = Math.hypot(cur[i][0] - a.fling!.from[0], cur[i][1] - a.fling!.from[1]);
            if (d < bd) { bd = d; best = i; }
          });
          if (best < 0) break;
          accF -= 1;
          const b = this.birds[best];
          const ang = Math.atan2(cur[best][0] - a.fling.from[0], cur[best][1] - a.fling.from[1]) + rng.range(-0.6, 0.6);
          const h = rng.range(3, 7);
          b.flungAt = t; b.vx = Math.sin(ang) * h; b.vz = Math.cos(ang) * h; b.vy = rng.range(28, 40); b.spin = rng.range(6, 12) * (rng.next() < 0.5 ? -1 : 1);
        }
      } else accF = 0;
      if (a.pile && lastTo) {
        accP = Math.min(2, accP + a.pile.rate * STEP);
        while (accP >= 1) {
          let best = -1, bd = Infinity;
          this.birds.forEach((b, i) => {
            if (!free(b)) return;
            const d = Math.hypot(cur[i][0] - lastTo![0], cur[i][1] - lastTo![1]);
            if (d < bd) { bd = d; best = i; }
          });
          if (best < 0) break;
          accP -= 1;
          const b = this.birds[best];
          // Lugar no monte: camadas cada vez menores e mais altas.
          const n = piled++;
          const layer = Math.floor(Math.cbrt(n * 1.3));
          const inLayer = n - Math.round(Math.pow(layer, 3) / 1.3);
          const r = Math.max(0, 1.3 - layer * 0.32);
          const a2 = inLayer * 2.4 + layer;
          b.piledAt = t; b.pcx = lastTo[0]; b.pcz = lastTo[1];
          b.px = Math.sin(a2) * r * (0.5 + hash1(n) * 0.5); b.pz = Math.cos(a2) * r * (0.5 + hash1(n + 9) * 0.5); b.py = layer * 0.42;
        }
      } else accP = 0;
      this.birds.forEach((_, i) => { this.pos[i][k * 2] = cur[i][0]; this.pos[i][k * 2 + 1] = cur[i][1]; });
    }
  }

  private instanced(geo: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    im.frustumCulled = false;
    this.ctx.scene.add(im);
    return im;
  }

  private at(i: number, t: number): [number, number] {
    const f = Math.max(0, t / STEP);
    const k = Math.min(this.steps - 2, Math.floor(f));
    const p = this.pos[i], u = f - k;
    return [p[k * 2] + (p[k * 2 + 2] - p[k * 2]) * u, p[k * 2 + 1] + (p[k * 2 + 3] - p[k * 2 + 1]) * u];
  }

  update(f: Frame): void {
    const t = f.t;
    const a = FlockAction.parse(this.ctx.tl.action(this.id, t));
    const look = a.to ?? a.look;
    let alive = 0;
    this.birds.forEach((b, i) => {
      let [x, z] = this.at(i, t);
      const [x2, z2] = this.at(i, t + 0.1);
      const sp = Math.hypot(x2 - x, z2 - z) / 0.1;
      let y = this.ctx.heightAt(x, z);
      let yaw = sp > 0.2 ? Math.atan2(x2 - x, z2 - z) : look ? Math.atan2(look[0] - x, look[1] - z) : b.ph;
      let pitch = 0, roll = 0, flap = 0;
      const hidden = a.hidden;
      if (t >= b.flungAt) {
        // Voando para a estratosfera: sobe, gira, bate as asas; some bem alto.
        const u = t - b.flungAt;
        x += b.vx * u; z += b.vz * u; y += b.vy * u - 0.5 * G * 0.15 * u * u;
        pitch = b.spin * u; roll = b.spin * 0.4 * u;
        flap = Math.sin(t * 30 + b.ph);
      } else if (t >= b.piledAt) {
        // Pulo até o lugar no monte e fica lá, se mexendo.
        const u = Math.min(1, (t - b.piledAt) / 0.45);
        const tx = b.pcx + b.px, tz = b.pcz + b.pz, ty = this.ctx.heightAt(b.pcx, b.pcz) + b.py;
        x = x + (tx - x) * u; z = z + (tz - z) * u; y = y + (ty - y) * u + Math.sin(u * Math.PI) * 1.2;
        yaw = b.ph * 3 + Math.sin(t * 3 + b.ph) * 0.4;
        roll = Math.sin(t * 7 + b.ph) * 0.12;
        flap = Math.max(0, Math.sin(t * 18 + b.ph)) * 0.6;
        alive++;
      } else {
        alive++;
        const w = Math.sin(t * (sp > 0.2 ? 14 : 2) + b.ph);
        roll = w * (sp > 0.2 ? 0.14 : 0.03);
        y += sp > 0.2 ? Math.abs(w) * 0.05 : 0;
        if (a.hiss) { pitch = 0.25; flap = 0.9 + Math.sin(t * 6 + b.ph) * 0.1; }
        if (sp > 2) flap = Math.sin(t * 22 + b.ph) * 0.8;
      }
      const sc = hidden ? 0 : 1;
      this.e.set(pitch, yaw, roll);
      this.q.setFromEuler(this.e);
      this.m4.compose(this.v.set(x, y, z), this.q, this.s.clone().multiplyScalar(sc));
      for (const p of this.parts) p.setMatrixAt(i, this.m4);
      // Asas: pivô no ombro (±0,23; 0,58; 0,12), abrem em z.
      for (const sd of [-1, 1]) {
        this.wl.makeTranslation(0.23 * sd, 0.58, 0.12).multiply(new THREE.Matrix4().makeRotationZ(sd * (Math.abs(flap) * 1.1 + 0.05)));
        this.wings.setMatrixAt(i * 2 + (sd > 0 ? 1 : 0), new THREE.Matrix4().multiplyMatrices(this.m4, this.wl));
      }
    });
    for (const p of [...this.parts, this.wings]) p.instanceMatrix.needsUpdate = true;
    this.alive = alive;
  }

  /** Âncoras do bando: "" (centro dos que estão no chão), "hero" / "hero.head" (um ganso da frente, para closes). */
  anchor(name: string, f: Frame): THREE.Vector3 | undefined {
    const t = f.t;
    const a = FlockAction.parse(this.ctx.tl.action(this.id, t));
    const target = a.to ?? a.look;
    let sx = 0, sz = 0, n = 0, best = -1, bd = Infinity;
    this.birds.forEach((b, i) => {
      if (t >= b.flungAt || t >= b.piledAt) return;
      const [x, z] = this.at(i, t);
      sx += x; sz += z; n++;
      const d = target ? Math.hypot(x - target[0], z - target[1]) : i;
      if (d < bd) { bd = d; best = i; }
    });
    if (name.startsWith('hero') && best >= 0) {
      const [x, z] = this.at(best, t);
      return new THREE.Vector3(x, this.ctx.heightAt(x, z) + (name.endsWith('head') ? 1.15 : 0.6) * this.def.scale, z);
    }
    if (!n) {
      // Todos no monte (ou voando): o centro do monte.
      const pb = this.birds.find((b) => t >= b.piledAt);
      if (pb) return new THREE.Vector3(pb.pcx, this.ctx.heightAt(pb.pcx, pb.pcz) + 0.8, pb.pcz);
      return target ? new THREE.Vector3(target[0], this.ctx.heightAt(target[0], target[1]) + 0.6, target[1]) : undefined;
    }
    return new THREE.Vector3(sx / n, this.ctx.heightAt(sx / n, sz / n) + 0.6, sz / n);
  }

  vars(): Record<string, number> {
    return { alive: this.alive, total: this.birds.length, flung: this.birds.length - this.alive };
  }
}
