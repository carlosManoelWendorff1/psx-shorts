import * as THREE from 'three';
import type { ImpactsDef } from '../../episodes/schema';
import { ImpactsAction, impactTimes, type Event } from '../actions';
import { box } from '../models';
import { hash1 } from '../rng';
import type { BuildCtx, Entity, Frame } from './types';

const CHUNKS = 18;
const SMOKE = 6;
const LIFE = 2.6;

/** Explosões (morteiro/artilharia): clarão, terra voando, fumaça subindo, cratera e tremor de câmera. */
export class Impacts implements Entity {
  readonly id: string;
  private readonly events: Event[];
  private readonly flash: THREE.InstancedMesh;
  private readonly dirt: THREE.InstancedMesh;
  private readonly smoke: THREE.InstancedMesh;
  private readonly craters: THREE.InstancedMesh;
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
    this.craters = this.inst(new THREE.CircleGeometry(2.2, 7).rotateX(-Math.PI / 2), ctx.mats.basic({ color: '#1c150e' }), Math.max(1, this.events.length));
    ctx.scene.add(this.light);
  }

  private inst(geo: THREE.BufferGeometry, mat: THREE.Material, n: number) {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    this.ctx.scene.add(m);
    return m;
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
      // Cratera fica para sempre depois da explosão.
      if (age >= 0) {
        const c = this.where(ev, f);
        this.m4.compose(this.v.set(c.x, c.y + 0.05, c.z), this.q.identity(), this.s.set(1, 1, 1));
        this.craters.setMatrixAt(idx, this.m4);
      } else this.craters.setMatrixAt(idx, zero);

      if (age < 0 || age > LIFE || slot >= this.def.pool) return;
      const c = this.where(ev, f).clone();
      const i = slot++;

      const fs = age < 0.25 ? 1.2 + age * 14 : 0;
      this.m4.compose(this.v.set(c.x, c.y + 1, c.z), this.q.identity(), this.s.set(fs, fs * 0.8, fs));
      this.flash.setMatrixAt(i, this.m4);
      light += Math.max(0, 1 - age * 2.5);

      for (let k = 0; k < CHUNKS; k++) {
        const sd = ev.seed * 97 + k;
        const vx = (hash1(sd) - 0.5) * 14, vz = (hash1(sd + 1) - 0.5) * 14, vy = 8 + hash1(sd + 2) * 12;
        const y = Math.max(0, vy * age - 12 * age * age);
        const landed = y === 0 && age > 0.2;
        const sc = (landed ? 0.6 : 1) * (0.5 + hash1(sd + 3));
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
    for (const m of [this.flash, this.dirt, this.smoke, this.craters]) m.instanceMatrix.needsUpdate = true;
  }
}
