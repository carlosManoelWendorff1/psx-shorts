import * as THREE from 'three';
import type { BoatDef } from '../../episodes/schema';
import { inflatable, rowboat, type BoatModel } from '../navalModels';
import { BoatAction, boatPath } from '../navalActions';
import type { PsxMaterials } from '../psx/materials';
import { islandTex } from '../psx/islandTextures';
import { hash1 } from '../rng';
import { easings } from '../timeline';
import type { BuildCtx, Entity, Frame } from './types';

/**
 * Bote (`kind: 'boat'`): a remo (piratas) ou inflável preto tático. Ordem `to: [x, z]` leva o bote até lá
 * durante o beat (sai de onde parou no beat anterior), apontando a proa para onde vai. Na água balança e deixa
 * esteira de espuma em "V"; chegando na areia, encalha (fica no chão, sem balançar).
 * Remos: giram no tolete em ciclos (`rowing`), prontos para remadores sentados em `x.seat0..N`.
 */
export class Boat implements Entity {
  readonly id: string;
  private readonly root = new THREE.Group();
  private readonly model: BoatModel;
  private readonly path: { from: [number, number]; to: [number, number] }[];
  private readonly headings: number[];
  private readonly wake: THREE.Mesh;
  private readonly wakeTex: THREE.Texture;
  private readonly spray: THREE.InstancedMesh;
  private readonly seed: number;
  private readonly m4 = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly center = new THREE.Vector3();

  constructor(private readonly def: BoatDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    this.model = def.model === 'inflatable' ? inflatable(ctx.mats, def.seats) : rowboat(ctx.mats, def.seats, def.color);
    this.root.add(this.model.group);
    ctx.scene.add(this.root);
    this.seed = hash1(def.pos[0] * 7.1 + def.pos[2]) * 10;
    this.path = boatPath(ctx.tl, def.id, [def.pos[0], def.pos[2]]);
    // Proa de cada beat: para onde anda; parado, herda a anterior.
    let h = def.rotY;
    this.headings = this.path.map((p) => {
      const dx = p.to[0] - p.from[0], dz = p.to[1] - p.from[1];
      if (dx * dx + dz * dz > 0.04) h = Math.atan2(dx, dz);
      return h;
    });
    ({ mesh: this.wake, tex: this.wakeTex } = wakeMesh(ctx.mats, def.model === 'inflatable' ? 1.6 : 1));
    ctx.scene.add(this.wake);
    const sprayMat = ctx.mats.basic({ color: '#e8f0f0', transparent: true, opacity: 0.8 });
    this.spray = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sprayMat, 24);
    this.spray.frustumCulled = false;
    ctx.scene.add(this.spray);
  }

  /** Posição [x, z] e velocidade no instante t (mesma conta em qualquer quadro). */
  private state(f: Frame, t: number): { x: number; z: number; heading: number; vx: number; vz: number } {
    const { beat, k } = f.tl.at(t);
    const p = this.path[beat.index];
    const e = easings.inOut(k);
    const x = p.from[0] + (p.to[0] - p.from[0]) * e, z = p.from[1] + (p.to[1] - p.from[1]) * e;
    // Velocidade: derivada da curva suave.
    const de = k < 0.5 ? 4 * k : 4 * (1 - k);
    const vx = ((p.to[0] - p.from[0]) * de) / beat.duration, vz = ((p.to[1] - p.from[1]) * de) / beat.duration;
    // Vira a proa no começo do beat (sem salto no corte).
    const prev = beat.index > 0 ? this.headings[beat.index - 1] : this.def.rotY;
    let dh = this.headings[beat.index] - prev;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    const turn = Math.min(1, k / 0.2);
    return { x, z, heading: prev + dh * turn * turn * (3 - 2 * turn), vx, vz };
  }

  update(f: Frame): void {
    const a = BoatAction.parse(f.tl.action(this.id, f.t));
    this.root.visible = !a.hidden;
    const st = this.state(f, f.t);
    const speed = Math.hypot(st.vx, st.vz);
    const t = f.t + this.seed;
    const wy = this.ctx.env.waterY;
    const ground = this.ctx.heightAt(st.x, st.z);
    const afloat = ground < wy - this.model.draft * 0.6;
    const y = afloat ? wy - this.model.draft + Math.sin(t * 1.4) * 0.07 : Math.max(ground - this.model.draft * 0.3, wy - this.model.draft);
    this.root.position.set(st.x, y, st.z);
    this.root.rotation.set(afloat ? Math.sin(t * 1.1) * 0.03 - Math.min(0.06, speed * 0.012) : -0.03, st.heading, afloat ? Math.sin(t * 0.9) * 0.04 : 0.05);
    this.center.set(st.x, y + 1, st.z);

    // Remos: ciclo de remada (puxa com a pá na água, volta com ela no ar).
    const rowing = !a.hidden && (a.rowing ?? speed > 0.15) && afloat;
    for (const o of this.model.oars) {
      const ph = rowing ? t * 3.2 : 0;
      o.pivot.rotation.set(0, 0, 0);
      o.pivot.rotation.y = o.side * Math.sin(ph) * 0.45;
      o.pivot.rotation.z = -o.side * (rowing ? 0.22 + Math.cos(ph) * 0.16 : 0.5);
    }

    // Esteira e espuma na proa.
    const wakeOn = !a.hidden && afloat && speed > 0.25;
    this.wake.visible = wakeOn;
    let ns = 0;
    if (wakeOn) {
      const L = this.model.length;
      const len = Math.min(14, 3 + speed * 2.2);
      this.wake.position.set(st.x - Math.sin(st.heading) * L * 0.45, wy + 0.04, st.z - Math.cos(st.heading) * L * 0.45);
      this.wake.rotation.set(0, st.heading, 0);
      this.wake.scale.set(1 + speed * 0.12, 1, len);
      this.wakeTex.offset.y = -f.t * 0.6;
      const bowX = st.x + Math.sin(st.heading) * L * 0.5, bowZ = st.z + Math.cos(st.heading) * L * 0.5;
      this.ctx.env.actor(this.id, bowX, bowZ, st.vx, st.vz);
      const motor = this.model.motor;
      for (let k = 0; k < this.spray.count; k++) {
        const ph = (f.t * 2.4 + k / this.spray.count) % 1;
        const sd = k * 7 + Math.floor(f.t * 2.4 + k / this.spray.count) * 13;
        const side = k % 2 ? 1 : -1;
        const fromMotor = motor && k % 3 === 0;
        const ox = fromMotor ? 0 : side * (0.6 + ph * 1.2), oz = fromMotor ? -L * 0.55 - ph * 1.5 : L * 0.42 - ph * 1.5;
        const c = Math.cos(st.heading), s = Math.sin(st.heading);
        const sz = 0.07 + hash1(sd) * 0.07 * Math.min(2, speed / 2);
        this.m4.compose(this.v.set(st.x + ox * c + oz * s, wy + 0.1 + 4 * ph * (1 - ph) * (fromMotor ? 0.9 : 0.5), st.z - ox * s + oz * c), this.q.identity(), this.s.set(sz, sz, sz));
        this.spray.setMatrixAt(ns++, this.m4);
      }
    }
    this.m4.makeScale(0, 0, 0);
    for (let i = ns; i < this.spray.count; i++) this.spray.setMatrixAt(i, this.m4);
    this.spray.instanceMatrix.needsUpdate = true;
    this.root.updateMatrixWorld(true);
  }

  /** Âncoras: "" (bote), bow, stern, seat0..N (assentos), motor. */
  anchor(name: string): THREE.Vector3 | undefined {
    const L = this.model.length;
    const local = (v: THREE.Vector3) => this.model.group.localToWorld(v.clone());
    if (name === 'bow') return local(new THREE.Vector3(0, 0.8, L / 2));
    if (name === 'stern') return local(new THREE.Vector3(0, 0.8, -L / 2));
    if (name === 'motor') return local(this.model.motor ?? new THREE.Vector3(0, 0.6, -L / 2));
    const m = name.match(/^seat(\d+)$/);
    if (m) {
      const s = this.model.seats[Number(m[1])];
      return s ? local(s) : undefined;
    }
    return this.center.clone();
  }
}

/** Esteira: duas faixas de espuma abrindo em "V" atrás da popa (comprimento = escala z). */
function wakeMesh(mats: PsxMaterials, width: number): { mesh: THREE.Mesh; tex: THREE.Texture } {
  const g = new THREE.BufferGeometry();
  const v: number[] = [], uv: number[] = [], idx: number[] = [];
  const N = 6;
  for (const sx of [1, -1]) {
    const base = v.length / 3;
    for (let i = 0; i <= N; i++) {
      const k = i / N;
      const spread = (0.5 + k * 3.2) * width;
      const w = (0.35 + k * 0.9) * width;
      v.push(sx * spread, 0, -k, sx * (spread + w), 0, -k);
      uv.push(0, k * 3, 1, k * 3);
    }
    for (let i = 0; i < N; i++) {
      const a = base + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  // Rastro do meio (água revolta atrás da popa).
  const base = v.length / 3;
  for (let i = 0; i <= N; i++) {
    const k = i / N;
    const w = (0.5 + k * 0.8) * width;
    v.push(-w, 0, -k, w, 0, -k);
    uv.push(0, k * 3, 1, k * 3);
  }
  for (let i = 0; i < N; i++) {
    const a = base + i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const tex = islandTex.foam(52);
  const mat = mats.basic({ map: tex, transparent: true, opacity: 0.7 });
  mat.depthWrite = false;
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 2;
  mesh.userData.noOcclude = true;
  return { mesh, tex };
}
