import * as THREE from 'three';
import type { CampDef, CampfireDef, TrapsDef } from '../../episodes/schema';
import { box, merge } from '../models';
import { tex } from '../psx/textures';
import { hash1 } from '../rng';
import type { BuildCtx, Entity, Frame } from './types';

/**
 * Armadilhas de estacas (fojo/punji). Ordens que herdam entre beats:
 *  - dug 0..1: o buraco sendo cavado (terra ao lado, estacas surgindo)
 *  - covered 0/1: coberto com galhos e folhas (invisível para quem passa)
 *  - sprung 0..1: a cobertura cede (alguém caiu)
 */
export class Traps implements Entity {
  readonly id: string;
  private readonly items: { pit: THREE.Mesh; spikes: THREE.Mesh; mound: THREE.Mesh; cover: THREE.Mesh; pos: THREE.Vector3 }[] = [];

  constructor(def: TrapsDef, ctx: BuildCtx) {
    this.id = def.id;
    const pitMat = ctx.mats.basic({ color: '#120c06' });
    const wood = ctx.mats.lambert({ map: tex.wood() });
    const dirt = ctx.mats.lambert({ map: tex.ground('dirt', 3) });
    const leaves = ctx.mats.lambert({ map: tex.foliage() });
    const spikeGeo = merge(
      Array.from({ length: 9 }, (_, i) => new THREE.ConeGeometry(0.05, 0.7, 4).translate(((i % 3) - 1) * 0.4, 0.35, (Math.floor(i / 3) - 1) * 0.4)),
    );
    for (const [x, z] of def.spots) {
      const y = ctx.heightAt(x, z);
      const pit = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), pitMat);
      pit.position.set(x, y + 0.035, z);
      const spikes = new THREE.Mesh(spikeGeo, wood);
      spikes.position.set(x, y - 0.4, z);
      const mound = new THREE.Mesh(merge([box(1.0, 0.35, 0.7, 0, 0.17, 0), box(0.6, 0.2, 0.5, 0.2, 0.4, 0)]), dirt);
      mound.position.set(x + 1.3, y, z);
      const cover = new THREE.Mesh(merge([box(1.6, 0.06, 1.6, 0, 0, 0), box(0.2, 0.15, 1.4, -0.4, 0.06, 0), box(0.2, 0.15, 1.4, 0.4, 0.06, 0.1)]), leaves);
      cover.position.set(x, y + 0.06, z);
      ctx.scene.add(pit, spikes, mound, cover);
      this.items.push({ pit, spikes, mound, cover, pos: new THREE.Vector3(x, y, z) });
    }
  }

  update(f: Frame): void {
    const dug = f.tl.actionCarry(this.id, 'dug', f.t, 0);
    const covered = f.tl.actionCarry(this.id, 'covered', f.t, 0);
    const sprung = f.tl.actionCarry(this.id, 'sprung', f.t, 0);
    this.items.forEach((it, i) => {
      // Cada armadilha começa um pouco depois da anterior (cavadas uma a uma).
      const d = Math.max(0, Math.min(1, dug * this.items.length - i * 0.7));
      it.pit.scale.setScalar(Math.max(0.001, d));
      it.pit.visible = d > 0.01;
      it.mound.visible = d > 0.05;
      it.mound.scale.setScalar(Math.max(0.001, d));
      it.spikes.visible = d > 0.6;
      it.spikes.position.y = it.pos.y - 0.6 + (d - 0.6) * 1.0; // pontas aparecem no fundo
      const s = Math.max(0, Math.min(1, sprung * this.items.length - i * 0.8));
      it.cover.visible = covered > 0.5 && s < 1;
      it.cover.position.y = it.pos.y + 0.06 - s * 0.8;
      it.cover.rotation.z = s * 0.6 * (hash1(i) > 0.5 ? 1 : -1);
    });
  }

  /** Âncoras: "traps" (primeira), "traps.2"... */
  anchor(name: string): THREE.Vector3 {
    const i = Math.min(this.items.length - 1, Number(name) || 0);
    return this.items[i].pos.clone().add(new THREE.Vector3(0, 0.3, 0));
  }
}

/**
 * Fogueira "dakota" (sem fumaça): buraco no chão com pedras, gravetos, chamas baixas,
 * panela fervendo num tripé e luz alaranjada trêmula. Ordem que herda: lit 0/1.
 */
export class Campfire implements Entity {
  readonly id: string;
  private readonly flames: THREE.Mesh[] = [];
  private readonly steam: THREE.Mesh[] = [];
  private readonly light = new THREE.PointLight('#ff9a40', 0, 14, 1.4);
  private readonly pos: THREE.Vector3;

  constructor(def: CampfireDef, ctx: BuildCtx) {
    this.id = def.id;
    const [x, , z] = def.pos;
    const y = ctx.heightAt(x, z) + def.pos[1];
    this.pos = new THREE.Vector3(x, y, z);
    const stone = ctx.mats.lambert({ map: tex.stone(4) });
    const wood = ctx.mats.lambert({ map: tex.wood() });
    const dark = ctx.mats.lambert({ map: tex.dark() });
    const g = new THREE.Group();
    g.position.copy(this.pos);
    const stones: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      stones.push(box(0.22, 0.14, 0.18, Math.sin(a) * 0.45, 0.06, Math.cos(a) * 0.45).rotateY(a));
    }
    g.add(new THREE.Mesh(merge(stones), stone));
    g.add(new THREE.Mesh(new THREE.CircleGeometry(0.38, 8).rotateX(-Math.PI / 2).translate(0, 0.02, 0), ctx.mats.basic({ color: '#1a0e06' })));
    g.add(new THREE.Mesh(merge([box(0.08, 0.08, 0.7, 0, 0.08, 0).rotateY(0.6), box(0.08, 0.08, 0.7, 0, 0.1, 0).rotateY(-0.7)]), wood));
    // Tripé + panela.
    g.add(new THREE.Mesh(merge([0, 2.1, 4.2].map((a) => box(0.04, 1.1, 0.04, Math.sin(a) * 0.35, 0.5, Math.cos(a) * 0.35).rotateY(0))), wood));
    g.add(new THREE.Mesh(merge([box(0.34, 0.24, 0.34, 0, 0.55, 0), box(0.02, 0.35, 0.02, 0, 0.85, 0)]), dark));
    const flameMat = ctx.mats.basic({ color: '#ffb040', fog: false });
    for (let i = 0; i < 4; i++) {
      const fl = new THREE.Mesh(box(0.16, 0.26, 0.16), flameMat);
      fl.position.set((i % 2) * 0.12 - 0.06, 0.18, Math.floor(i / 2) * 0.12 - 0.06);
      g.add(fl);
      this.flames.push(fl);
    }
    const steamMat = ctx.mats.basic({ color: '#d8d8d0', transparent: true, opacity: 0.5 });
    for (let i = 0; i < 5; i++) {
      const st = new THREE.Mesh(box(0.1, 0.1, 0.1), steamMat);
      g.add(st);
      this.steam.push(st);
    }
    ctx.scene.add(g, this.light);
    this.light.position.copy(this.pos).add(new THREE.Vector3(0, 0.8, 0));
  }

  update(f: Frame): void {
    const lit = f.tl.actionCarry(this.id, 'lit', f.t, 0) > 0.5;
    const t = f.t;
    this.flames.forEach((fl, i) => {
      fl.visible = lit;
      const k = 0.7 + 0.5 * hash1(Math.floor(t * 14) + i * 3);
      fl.scale.set(k, k * 1.3, k);
    });
    this.steam.forEach((st, i) => {
      st.visible = lit;
      const life = (t * 0.6 + i / this.steam.length) % 1;
      st.position.set(Math.sin(t + i) * 0.08, 0.75 + life * 0.9, Math.cos(t * 0.7 + i) * 0.08);
      st.scale.setScalar(0.6 + life);
    });
    this.light.intensity = lit ? 5 * (0.8 + 0.3 * hash1(Math.floor(t * 12))) : 0;
  }

  anchor(): THREE.Vector3 {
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
