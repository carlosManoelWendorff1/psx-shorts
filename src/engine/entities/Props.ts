import * as THREE from 'three';
import type { CampDef, CampfireDef, TrapsDef } from '../../episodes/schema';
import type { Hole } from '../env/terrain';
import { box, merge } from '../models';
import { tex } from '../psx/textures';
import { hash1 } from '../rng';
import type { BuildCtx, Entity, Frame } from './types';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Raio e profundidade da cova de estacas. */
const PIT_R = 0.8;
const PIT_D = 1.3;

/**
 * Armadilhas de estacas (fojo/punji), com buraco de verdade no terreno (env/terrain).
 * Ordens que herdam entre beats:
 *  - dug 0..1: cavando (a cova abre e aprofunda, torrões voam, o monte de terra ao lado cresce;
 *    no fim as estacas são fincadas no fundo). Várias armadilhas são cavadas uma depois da outra.
 *  - covered 0/1: tapada com galhos e folhas (firme: quem pisa não afunda até ceder)
 *  - sprung 0..1: a cobertura cede e cai dentro da cova
 * Âncoras: "armadilhas" / "armadilhas.1" (boca da cova), "armadilhas.1.pit" (fundo, para closes nas estacas).
 */
export class Traps implements Entity {
  readonly id: string;
  private readonly items: { hole: Hole; spikes: THREE.Mesh; cover: THREE.Group; pieces: THREE.Object3D[]; pos: THREE.Vector3 }[] = [];

  constructor(def: TrapsDef, ctx: BuildCtx) {
    this.id = def.id;
    const wood = ctx.mats.lambert({ map: tex.wood() });
    const leaves = ctx.mats.lambert({ map: tex.foliage(), side: THREE.DoubleSide });
    const n = def.spots.length;
    // Estacas: pontas afiadas, um pouco tortas, espalhadas no fundo.
    const stakes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + hash1(i) * 0.5, r = i === 0 ? 0 : 0.18 + hash1(i + 9) * 0.4;
      const h = 0.55 + hash1(i + 3) * 0.25;
      stakes.push(
        new THREE.ConeGeometry(0.045, h, 4)
          .translate(0, h / 2, 0)
          .rotateX((hash1(i + 5) - 0.5) * 0.35)
          .rotateZ((hash1(i + 7) - 0.5) * 0.35)
          .translate(Math.cos(a) * r, 0, Math.sin(a) * r),
      );
    }
    const spikeGeo = merge(stakes);
    const tl = ctx.tl;
    def.spots.forEach(([x, z], i) => {
      const y = ctx.heightAt(x, z);
      // Cada armadilha começa um pouco depois da anterior (cavadas uma a uma).
      const dugAt = (t: number) => clamp01(tl.actionCarry(def.id, 'dug', t, 0) * n - i * 0.7);
      const coveredAt = (t: number) => dugAt(t) > 0.97 && clamp01(tl.actionCarry(def.id, 'covered', t, 0) * n - i * 0.7) > 0.5;
      const sprungAt = (t: number) => clamp01(tl.actionCarry(def.id, 'sprung', t, 0) * n - i * 0.8);
      const side = hash1(i * 3.3) > 0.5 ? 1 : -1;
      const hole = ctx.terrain.addHole({
        x,
        z,
        radius: PIT_R,
        depth: PIT_D,
        kind: 'pit',
        progress: dugAt,
        capped: (t) => coveredAt(t) && sprungAt(t) < 0.2,
        mound: { dx: 1.55 * side, dz: 0.35, size: 1.15 },
      });
      const spikes = new THREE.Mesh(spikeGeo, wood);
      // Cobertura: quatro "tampas" de folhas sobre galhos + três galhos atravessados. Cada peça gira na borda.
      const cover = new THREE.Group();
      cover.position.set(x, y, z);
      const pieces: THREE.Object3D[] = [];
      for (let j = 0; j < 4; j++) {
        const pivot = new THREE.Object3D();
        const leaf = new THREE.Mesh(new THREE.CircleGeometry(1.05, 3, -Math.PI / 4, Math.PI / 2).rotateX(-Math.PI / 2), leaves);
        pivot.add(leaf);
        pivot.rotation.y = (j / 4) * Math.PI * 2;
        cover.add(pivot);
        pieces.push(pivot);
      }
      for (let j = 0; j < 3; j++) {
        const stick = new THREE.Object3D();
        stick.position.set((j - 1) * 0.45, 0.08, 0);
        stick.rotation.y = 0.3 * (j - 1) + hash1(i * 5 + j) * 0.3;
        stick.add(new THREE.Mesh(box(0.08, 0.07, 2.0), wood));
        cover.add(stick);
        pieces.push(stick);
      }
      ctx.scene.add(spikes, cover);
      this.items.push({ hole, spikes, cover, pieces, pos: new THREE.Vector3(x, y, z) });
    });
  }

  update(f: Frame): void {
    const covered = f.tl.actionCarry(this.id, 'covered', f.t, 0);
    const sprung = f.tl.actionCarry(this.id, 'sprung', f.t, 0);
    const n = this.items.length;
    this.items.forEach((it, i) => {
      const d = clamp01(it.hole.progress(f.t));
      // Estacas fincadas no fim da escavação, subindo do fundo.
      const plant = clamp01((d - 0.82) / 0.18);
      it.spikes.visible = plant > 0;
      it.spikes.position.set(it.pos.x, it.pos.y - PIT_D * d - 0.5 * (1 - plant), it.pos.z);
      const s = clamp01(sprung * n - i * 0.8);
      it.cover.visible = d > 0.97 && clamp01(covered * n - i * 0.7) > 0.5;
      // Cobertura cedendo: as peças tombam para dentro e caem até as estacas.
      it.pieces.forEach((p, j) => {
        const k = clamp01(s * 1.6 - j * 0.08);
        const fall = k * k;
        const drop = fall * (PIT_D - 0.45 - hash1(i * 7 + j) * 0.25);
        if (j < 4) {
          // Tampa de folhas: escorrega para o centro, afunda e inclina.
          p.position.set(0, 0.05 - drop, 0);
          p.scale.setScalar(1 - fall * 0.3);
          p.rotation.x = fall * 0.5 * (j % 2 ? 1 : -1);
        } else {
          p.position.y = 0.08 - drop;
          p.rotation.x = fall * (j % 2 ? 0.9 : -0.9);
          p.rotation.z = fall * (j - 5) * 0.5;
        }
      });
    });
  }

  anchor(name: string): THREE.Vector3 {
    const [idx, part] = name.split('.');
    const it = this.items[Math.min(this.items.length - 1, Number(idx) || 0)];
    if (part === 'pit') return it.pos.clone().add(new THREE.Vector3(0, -PIT_D * 0.7, 0));
    return it.pos.clone().add(new THREE.Vector3(0, 0.3, 0));
  }
}

/** Buraco da fogueira dakota e o túnel de ar ao lado. */
const FIRE_R = 0.42;
const FIRE_D = 0.5;
const AIR_R = 0.16;
const AIR_D = 0.42;

/**
 * Fogueira "dakota" (sem fumaça): buraco de verdade no chão com o fogo dentro, um segundo buraco menor
 * ao lado (túnel de ar que alimenta a chama), pedras na borda, tripé com panela fervendo e luz trêmula.
 * Ordens que herdam: lit 0/1; dug 0..1 (opcional: sem `dug` no roteiro, o buraco já está pronto).
 */
export class Campfire implements Entity {
  readonly id: string;
  private readonly flames: THREE.Mesh[] = [];
  private readonly steam: THREE.Mesh[] = [];
  private readonly light = new THREE.PointLight('#ff9a40', 0, 14, 1.4);
  private readonly pos: THREE.Vector3;
  private readonly hole: Hole;
  private readonly inner = new THREE.Group();
  private readonly rim = new THREE.Group();
  private readonly fireY: number;

  constructor(def: CampfireDef, ctx: BuildCtx) {
    this.id = def.id;
    const [x, , z] = def.pos;
    const y = ctx.heightAt(x, z) + def.pos[1];
    this.pos = new THREE.Vector3(x, y, z);
    const tl = ctx.tl;
    const scripted = tl.beats.some((b) => b.actions[def.id]?.dug !== undefined);
    const dugAt = scripted ? (t: number) => clamp01(tl.actionCarry(def.id, 'dug', t, 0)) : () => 1;
    this.hole = ctx.terrain.addHole({ x, z, radius: FIRE_R, depth: FIRE_D, kind: 'pit', progress: dugAt, mound: { dx: -0.95, dz: -0.5, size: 0.6 }, digFx: scripted });
    // Túnel de ar: cavado no fim, ao lado do buraco principal.
    ctx.terrain.addHole({ x: x + 0.8, z: z + 0.1, radius: AIR_R, depth: AIR_D, kind: 'pit', progress: (t) => clamp01(dugAt(t) * 2.5 - 1.5), digFx: false });
    this.fireY = -FIRE_D + 0.06;

    const stone = ctx.mats.lambert({ map: tex.stone(4) });
    const wood = ctx.mats.lambert({ map: tex.wood() });
    const dark = ctx.mats.lambert({ map: tex.dark() });
    const ash = ctx.mats.lambert({ color: '#2a221c' });
    this.rim.position.copy(this.pos);
    this.inner.position.copy(this.pos);
    const stones: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      if (Math.cos(a) > 0.9) continue; // abertura para o túnel de ar (+x)
      stones.push(box(0.2, 0.12, 0.16, 0, 0.04, 0).rotateY(-a).translate(Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56));
    }
    this.rim.add(new THREE.Mesh(merge(stones), stone));
    // Tripé com panela pendurada sobre a boca do buraco.
    this.rim.add(new THREE.Mesh(merge([0, 2.1, 4.2].map((a) => box(0.04, 1.2, 0.04, Math.sin(a) * 0.5, 0.55, Math.cos(a) * 0.5))), wood));
    this.rim.add(new THREE.Mesh(merge([box(0.3, 0.22, 0.3, 0, 0.32, 0), box(0.02, 0.6, 0.02, 0, 0.75, 0)]), dark));
    // Dentro do buraco: brasas e lenha cruzada no fundo.
    this.inner.add(new THREE.Mesh(new THREE.CircleGeometry(0.28, 7).rotateX(-Math.PI / 2).translate(0, this.fireY, 0), ash));
    this.inner.add(new THREE.Mesh(merge([box(0.06, 0.06, 0.5, 0, this.fireY + 0.05, 0).rotateY(0.6), box(0.06, 0.06, 0.5, 0, this.fireY + 0.08, 0).rotateY(-0.7)]), wood));
    const flameMat = ctx.mats.basic({ color: '#ffb040', fog: false });
    const coreMat = ctx.mats.basic({ color: '#fff0a0', fog: false });
    for (let i = 0; i < 5; i++) {
      const fl = new THREE.Mesh(box(0.13, 0.26, 0.13), i === 4 ? coreMat : flameMat);
      fl.position.set(i === 4 ? 0 : (i % 2) * 0.12 - 0.06, this.fireY + 0.16, i === 4 ? 0 : Math.floor(i / 2) * 0.12 - 0.06);
      this.inner.add(fl);
      this.flames.push(fl);
    }
    const steamMat = ctx.mats.basic({ color: '#d8d8d0', transparent: true, opacity: 0.5 });
    for (let i = 0; i < 5; i++) {
      const st = new THREE.Mesh(box(0.1, 0.1, 0.1), steamMat);
      this.rim.add(st);
      this.steam.push(st);
    }
    ctx.scene.add(this.rim, this.inner, this.light);
    this.light.position.copy(this.pos).add(new THREE.Vector3(0, 0.25, 0));
  }

  update(f: Frame): void {
    const ready = clamp01(this.hole.progress(f.t)) > 0.97;
    const lit = ready && f.tl.actionCarry(this.id, 'lit', f.t, 0) > 0.5;
    const t = f.t;
    this.rim.visible = ready;
    this.inner.visible = ready;
    this.flames.forEach((fl, i) => {
      fl.visible = lit;
      const k = 0.7 + 0.5 * hash1(Math.floor(t * 14) + i * 3);
      fl.scale.set(k, k * 1.3, k);
    });
    this.steam.forEach((st, i) => {
      st.visible = lit;
      const life = (t * 0.6 + i / this.steam.length) % 1;
      st.position.set(Math.sin(t + i) * 0.08, 0.45 + life * 0.9, Math.cos(t * 0.7 + i) * 0.08);
      st.scale.setScalar(0.6 + life);
    });
    this.light.intensity = lit ? 5 * (0.8 + 0.3 * hash1(Math.floor(t * 12))) : 0;
  }

  /** Âncoras: "" (acima da fogueira), "pit" (dentro do buraco, no fogo). */
  anchor(name: string): THREE.Vector3 {
    if (name === 'pit') return this.pos.clone().add(new THREE.Vector3(0, this.fireY + 0.15, 0));
    return this.pos.clone().add(new THREE.Vector3(0, 0.5, 0));
  }
}

/**
 * Acampamento: barracas de lona em "A", fogueiras (acendem sozinhas à noite), caixotes e barris.
 * Ordem que herda: built 0/1 (antes de montarem, nada aparece).
 */
export class Camp implements Entity {
  readonly id: string;
  private readonly root = new THREE.Group();
  private readonly flames: THREE.Mesh[] = [];
  private readonly lights: THREE.PointLight[] = [];
  private readonly center = new THREE.Vector3();

  constructor(def: CampDef, ctx: BuildCtx) {
    this.id = def.id;
    ctx.scene.add(this.root);
    const lona = ctx.mats.lambert({ map: tex.canvas() });
    const dark = ctx.mats.basic({ color: '#120e08' });
    const wood = ctx.mats.lambert({ map: tex.wood() });
    // Barraca: prisma triangular ao longo de z, porta escura na frente (+z).
    const shape = new THREE.Shape();
    shape.moveTo(-1.3, 0); shape.lineTo(1.3, 0); shape.lineTo(0, 1.9); shape.closePath();
    const tentGeo = new THREE.ExtrudeGeometry(shape, { depth: 3.2, bevelEnabled: false }).translate(0, 0, -1.6);
    const door = new THREE.Shape();
    door.moveTo(-0.5, 0); door.lineTo(0.5, 0); door.lineTo(0, 1.2); door.closePath();
    const doorGeo = new THREE.ShapeGeometry(door).translate(0, 0, 1.62);
    for (const [x, z, rot] of def.tents) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(tentGeo, lona), new THREE.Mesh(doorGeo, dark));
      g.add(new THREE.Mesh(merge([box(0.06, 2.3, 0.06, 0, 1.0, 1.7), box(0.06, 2.3, 0.06, 0, 1.0, -1.7)]), wood));
      g.position.set(x, ctx.heightAt(x, z), z);
      g.rotation.y = (rot * Math.PI) / 180;
      this.root.add(g);
    }
    const flameMat = ctx.mats.basic({ color: '#ffa63a', fog: false });
    const stone = ctx.mats.lambert({ map: tex.stone(6) });
    for (const [x, z] of def.fires) {
      const y = ctx.heightAt(x, z);
      const ring = new THREE.Mesh(merge(Array.from({ length: 7 }, (_, i) => box(0.25, 0.16, 0.2, Math.sin((i / 7) * 6.28) * 0.5, 0.08, Math.cos((i / 7) * 6.28) * 0.5))), stone);
      ring.position.set(x, y, z);
      const fl = new THREE.Mesh(merge([box(0.3, 0.5, 0.3, 0, 0.3, 0), box(0.2, 0.35, 0.2, 0.15, 0.25, 0.1)]), flameMat);
      fl.position.set(x, y, z);
      const light = new THREE.PointLight('#ff9a40', 0, 16, 1.3);
      light.position.set(x, y + 1, z);
      this.root.add(ring, fl);
      ctx.scene.add(light);
      this.flames.push(fl);
      this.lights.push(light);
    }
    for (const [i, [x, z]] of def.crates.entries()) {
      const m = i % 2
        ? new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.9, 7).translate(0, 0.45, 0), wood)
        : new THREE.Mesh(merge([box(0.8, 0.7, 0.8, 0, 0.35, 0), box(0.7, 0.6, 0.7, 0.2, 1.0, 0.1)]), wood);
      m.position.set(x, ctx.heightAt(x, z), z);
      m.rotation.y = hash1(i) * 3;
      this.root.add(m);
    }
    const n = Math.max(1, def.tents.length);
    this.center.set(def.tents.reduce((s, t) => s + t[0], 0) / n, 1.2, def.tents.reduce((s, t) => s + t[1], 0) / n);
  }

  update(f: Frame): void {
    const built = f.tl.actionCarry(this.id, 'built', f.t, 0) > 0.5;
    this.root.visible = built;
    const lit = built && f.night > 0.35;
    this.flames.forEach((fl, i) => {
      fl.visible = lit;
      const k = 0.75 + 0.45 * hash1(Math.floor(f.t * 12) + i * 5);
      fl.scale.set(k, k * 1.25, k);
      this.lights[i].intensity = lit ? 6 * k : 0;
    });
  }

  anchor(): THREE.Vector3 {
    return this.center;
  }
}
