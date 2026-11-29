import * as THREE from 'three';
import type { CrowdDef } from '../../episodes/schema';
import { CrowdAction } from '../actions';
import { civilianParts } from '../models';
import { hashString, Rng } from '../rng';
import type { BuildCtx, Entity, Frame } from './types';

const STEP = 1 / 30;
const SHIRTS = ['#c8c2b4', '#7a2d2d', '#2e4a6b', '#c9a227', '#3d6b47', '#5b3a6b', '#9a9a9a', '#b5673a'];
const PULL_TIME = 2.4;
const RUN = 4.2;
const MAX_FLEE = 14;

interface Person {
  home: THREE.Vector2;
  yaw: number;
  phase: number;
  takenAt: number;
  takenFrom: THREE.Vector3;
  takenTo: THREE.Vector3;
}

/**
 * Multidão de civis: ficam parados conversando, fogem de um ponto,
 * e alguns são puxados até um destino (o portal) e somem.
 */
export class Crowd implements Entity {
  readonly id: string;
  private readonly people: Person[] = [];
  private readonly parts: THREE.InstancedMesh[];
  /** Segundos acumulados de fuga até cada passo. */
  private readonly fleeTime: Float32Array;
  private readonly fleeFrom: (THREE.Vector2 | null)[];
  private taken = 0;
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3(1, 1, 1);
  private readonly p2 = new THREE.Vector2();

  constructor(private readonly def: CrowdDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    const rng = new Rng(hashString(def.id) + def.seed);
    const [x0, x1, z0, z1] = def.area;
    for (let i = 0; i < def.count; i++)
      this.people.push({
        home: new THREE.Vector2(rng.range(x0, x1), rng.range(z0, z1)),
        yaw: rng.next() * Math.PI * 2,
        phase: rng.next() * 6.28,
        takenAt: Infinity,
        takenFrom: new THREE.Vector3(),
        takenTo: new THREE.Vector3(),
      });
    this.parts = civilianParts(ctx.mats).map((p) => {
      const m = new THREE.InstancedMesh(p.geo, p.mat, def.count);
      m.frustumCulled = false;
      ctx.scene.add(m);
      return m;
    });
    const col = new THREE.Color();
    this.people.forEach((_, i) => this.parts[0].setColorAt(i, col.set(SHIRTS[rng.int(SHIRTS.length)])));

    // Pré-cálculo: tempo de fuga acumulado, ponto de fuga e quem é levado quando.
    const steps = Math.ceil(ctx.tl.duration / STEP) + 2;
    this.fleeTime = new Float32Array(steps);
    this.fleeFrom = new Array(steps).fill(null);
    let ft = 0;
    let from: THREE.Vector2 | null = null;
    let acc = 0;
    for (let i = 0; i < steps; i++) {
      const t = i * STEP;
      const a = CrowdAction.parse(ctx.tl.action(def.id, t));
      if (a.flee) from = new THREE.Vector2(a.flee[0], a.flee[1]);
      this.fleeTime[i] = ft;
      this.fleeFrom[i] = from;
      if (a.flee) ft += STEP;
      if (a.abduct) {
        acc += a.abduct.rate * STEP;
        while (acc >= 1) {
          acc -= 1;
          const to = new THREE.Vector3(...a.abduct.to);
          // Leva alguém entre os mais próximos do destino que ainda está livre.
          const free = this.people.filter((p) => p.takenAt === Infinity);
          if (!free.length || this.people.length - free.length >= a.abduct.max) break;
          free.sort((p, q) => this.at(p, t).distanceTo(to) - this.at(q, t).distanceTo(to));
          const p = free[Math.min(free.length - 1, rng.int(6))];
          p.takenAt = t;
          p.takenFrom.copy(this.at(p, t));
          p.takenTo.copy(to);
        }
      }
    }
  }

  /** Posição de uma pessoa livre no instante t (casa + fuga). */
  private at(p: Person, t: number, out = new THREE.Vector3()): THREE.Vector3 {
    const i = Math.min(this.fleeTime.length - 1, Math.max(0, Math.floor(t / STEP)));
    const from = this.fleeFrom[i];
    out.set(p.home.x, 0, p.home.y);
    if (from) {
      this.p2.copy(p.home).sub(from);
      const len = this.p2.length() || 1;
      const d = Math.min(MAX_FLEE, this.fleeTime[i] * RUN);
      out.x += (this.p2.x / len) * d;
      out.z += (this.p2.y / len) * d;
    }
    out.y = this.ctx.heightAt(out.x, out.z);
    return out;
  }

  update(f: Frame): void {
    const i0 = Math.min(this.fleeTime.length - 1, Math.floor(f.t / STEP));
    const running = i0 > 0 && this.fleeTime[i0] > this.fleeTime[i0 - 1] && this.fleeTime[i0] * RUN < MAX_FLEE;
    const from = this.fleeFrom[i0];
    let taken = 0;
    this.people.forEach((p, i) => {
      let yaw = p.yaw;
      let pitch = 0;
      let bob = 0;
      if (f.t >= p.takenAt) {
        taken++;
        const k = (f.t - p.takenAt) / PULL_TIME;
        if (k >= 1) {
          this.m4.makeScale(0, 0, 0);
          for (const m of this.parts) m.setMatrixAt(i, this.m4);
          return;
        }
        // Arrastado: escorrega até o destino, inclinado para trás, e "afunda" no final.
        this.v.lerpVectors(p.takenFrom, p.takenTo, k * k);
        this.v.y = p.takenFrom.y + Math.sin(k * Math.PI) * 0.6;
        yaw = Math.atan2(p.takenFrom.x - p.takenTo.x, p.takenFrom.z - p.takenTo.z);
        pitch = 0.7;
        const sc = k > 0.85 ? (1 - k) / 0.15 : 1;
        this.s.set(sc, sc, sc);
      } else {
        this.at(p, f.t, this.v);
        if (from && running) {
          yaw = Math.atan2(p.home.x - from.x, p.home.y - from.y);
          bob = Math.abs(Math.sin(f.t * 11 + p.phase)) * 0.15;
          pitch = -0.15;
        } else yaw = p.yaw + Math.sin(f.t * 0.6 + p.phase) * 0.3;
        this.s.set(1, 1, 1);
      }
      this.v.y += bob;
      this.e.set(-pitch, yaw, 0);
      this.m4.compose(this.v, this.q.setFromEuler(this.e), this.s);
      for (const m of this.parts) m.setMatrixAt(i, this.m4);
    });
    for (const m of this.parts) m.instanceMatrix.needsUpdate = true;
    this.taken = taken;
  }

  anchor(): THREE.Vector3 {
    const [x0, x1, z0, z1] = this.def.area;
    return new THREE.Vector3((x0 + x1) / 2, 1.2, (z0 + z1) / 2);
  }

  vars(): Record<string, number> {
    return { taken: this.taken, total: this.people.length };
  }
}
