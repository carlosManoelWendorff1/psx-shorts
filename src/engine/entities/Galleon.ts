import * as THREE from 'three';
import type { ShipDef } from '../../episodes/schema';
import type { Hole } from '../env/terrain';
import { FireFx } from '../fx/FireFx';
import { box, merge } from '../models';
import { galleon, galleonHalf, type GalleonModel } from '../navalModels';
import { broadsideShots, explodeTime, fireLevel, GalleonAction, sinkLevel, type CannonShot } from '../navalActions';
import { hash1 } from '../rng';
import { easings, sampleRange } from '../timeline';
import type { BuildCtx, Entity, Frame } from './types';

/** Vento (m/s em x do mundo) que leva a fumaça. */
const WIND = 1.4;
/** Quanto tempo a fumaça de um disparo fica no ar (s). */
const SMOKE_LIFE = 8;

/**
 * Galeão pirata (`kind: 'ship', model: 'galleon'`). Balança ancorado, a Jolly Roger tremula, lanternas da popa
 * acendem à noite. Ordens (ver navalActions.ts): `broadside` (bordada com clarão, fumaça branca e balas que abrem
 * crateras no sistema de buracos do terreno ou levantam água), `fire` 0..1, `sink` 0..1 e `explode` (paiol).
 * Tudo depende só de `f.t`.
 */
export class Galleon implements Entity {
  readonly id: string;
  private readonly root = new THREE.Group();
  private readonly hull = new THREE.Group();
  private readonly model: GalleonModel;
  private readonly fx: FireFx;
  private readonly base: THREE.Vector3;
  private readonly seed: number;
  private readonly shots: CannonShot[];
  private readonly holes: Hole[];
  private readonly lands: ({ p: THREE.Vector3; wet: boolean } | null)[];
  private readonly te: number | null;
  private readonly blastAt: THREE.Vector3;
  private readonly lanternLight = new THREE.PointLight('#ffc070', 0, 34, 1.3);
  private readonly fireLight = new THREE.PointLight('#ff8a30', 0, 90, 1.2);
  private readonly flashLight = new THREE.PointLight('#ffd890', 0, 260, 1);
  private readonly sailColor = new THREE.Color('#ffffff');
  private readonly charColor = new THREE.Color('#2b241c');
  private readonly v = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();
  private readonly center = new THREE.Vector3();
  private readonly charge = new THREE.Group();
  private readonly led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: '#ff2a1a' }));
  private chargeAt = Infinity;

  constructor(def: ShipDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    this.model = galleon(ctx.mats, { flag: def.flag });
    this.model.group.position.y = -this.model.draft;
    this.hull.add(this.model.group);
    this.root.add(this.hull);
    this.root.rotation.y = def.rotY;
    this.base = new THREE.Vector3(...def.pos);
    this.root.position.copy(this.base);
    this.seed = hash1(def.pos[0] * 13 + def.pos[2]) * 10;
    ctx.scene.add(this.root, this.lanternLight, this.fireLight, this.flashLight);
    this.fx = new FireFx(ctx.scene, ctx.mats, { flames: 260, smoke: 420, fireballs: 40, chunks: 220, embers: 200, drops: 220, balls: 24 });
    this.shots = broadsideShots(ctx.tl, def.id);
    this.holes = this.shots.map((s) =>
      ctx.terrain.addHole({ x: 0, z: 0, radius: 1.7, depth: 0.75, kind: 'crater', digFx: false, progress: (t) => (t < s.land ? 0 : Math.min(1, (t - s.land) / 0.12)) }, false),
    );
    this.lands = this.shots.map(() => null);
    // Carga explosiva no costado voltado para a ilha (bombordo, +x do modelo), à altura do paiol.
    for (const b of ctx.tl.beats) {
      const a = GalleonAction.parse(b.actions[def.id] ?? {});
      if (typeof a.charge === 'number') { this.chargeAt = b.start + a.charge; break; }
    }
    const cz = 2, cy = 4.2, cx = galleonHalf(cz, cy) + 0.07;
    this.charge.add(new THREE.Mesh(merge([box(0.12, 0.22, 0.34, 0, 0, 0), box(0.13, 0.04, 0.36, 0, 0.04, 0)]), ctx.mats.lambert({ color: '#4a4f2c' })));
    this.led.position.set(0.07, 0.06, 0.1);
    this.charge.add(this.led);
    this.charge.position.set(cx, cy, cz);
    this.model.group.add(this.charge);
    this.te = explodeTime(ctx.tl, def.id);
    const mag = this.model.points.magazine;
    this.blastAt = mag.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), def.rotY).add(this.base);
    this.blastAt.y = 1.5;
  }

  private sideOf(s: CannonShot, target: THREE.Vector3): 'port' | 'starboard' {
    if (s.side !== 'auto') return s.side;
    // Bombordo = +x local. Lado virado para o alvo.
    const local = this.hull.worldToLocal(this.v2.copy(target));
    return local.x >= 0 ? 'port' : 'starboard';
  }

  /** Onde a bala `i` cai (decidido uma vez e guardado; alvo fixo = sempre igual). */
  private land(i: number, f: Frame): { p: THREE.Vector3; wet: boolean } {
    let l = this.lands[i];
    if (!l) {
      const s = this.shots[i];
      const a = GalleonAction.parse(f.tl.beats[s.beat].actions[this.id]);
      const c = f.resolve(a.broadside!.target).clone();
      const sp = a.broadside!.spread;
      c.x += (hash1(s.seed * 1.3) - 0.5) * sp * 2;
      c.z += (hash1(s.seed * 2.9) - 0.5) * sp * 1.4;
      c.y = this.ctx.terrain.baseAt(c.x, c.z);
      const wet = this.ctx.env.isWater(c.x, c.z);
      if (wet) c.y = this.ctx.env.waterY;
      else this.ctx.terrain.place(this.holes[i], c.x, c.z);
      l = { p: c, wet };
      this.lands[i] = l;
    }
    return l;
  }

  update(f: Frame): void {
    const t = f.t;
    const a = GalleonAction.parse(f.tl.action(this.id, t));
    const back = sampleRange(a.offset, easings.inOut(f.at.k));
    const yaw = this.root.rotation.y;
    const sink = sinkLevel(f.tl, this.id, t);
    const ts = t + this.seed;
    const calm = 1 - sink;
    this.root.position.set(this.base.x - Math.sin(yaw) * back, this.base.y + Math.sin(ts * 0.8) * 0.18 * calm - easings.in(sink) * 20, this.base.z - Math.cos(yaw) * back);
    // Afundando: aderna para boreste e embica de popa (a proa sobe).
    this.hull.rotation.set(Math.sin(ts * 0.45) * 0.012 * calm - sink * 0.2, 0, Math.sin(ts * 0.6) * 0.022 * calm + sink * 0.42);
    this.root.updateMatrixWorld(true);
    this.center.set(0, 6, 0);
    this.hull.localToWorld(this.center);

    this.waveFlag(t);
    this.fx.begin();
    this.fx.setLight(1 - 0.62 * f.night);

    // Lanternas e janelas da popa.
    const lit = a.lanterns ?? f.night > 0.3;
    const glow = lit ? 0.85 + 0.15 * hash1(Math.floor(t * 9)) : 0.18;
    this.model.lanternMat.color.setRGB(1 * glow + 0.1, 0.82 * glow + 0.08, 0.48 * glow);
    this.model.windowMat.emissive.setRGB(0.9, 0.62, 0.25).multiplyScalar(lit ? 0.75 * calm : 0);
    if (!this.model.windowMat.emissiveMap) {
      this.model.windowMat.emissiveMap = this.model.windowMat.map;
      this.model.windowMat.needsUpdate = true;
    }
    this.lanternLight.intensity = lit ? 14 * glow * calm : 0;
    this.hull.localToWorld(this.lanternLight.position.copy(this.model.lanterns[1]).add(this.v.set(0, 0.4, -1.5)));

    const te = explodeTime(f.tl, this.id) ?? Infinity;
    this.charge.visible = t >= this.chargeAt && t < te;
    this.led.visible = Math.floor(t * 2.5) % 2 === 0;

    this.cannons(f);
    this.burn(f, sink);
    this.explosion(f);
    this.fx.end();
  }

  /** Bandeira: onda correndo do mastro para a ponta (presa no mastro). */
  private waveFlag(t: number): void {
    const fl = this.model.flag;
    if (!fl) return;
    const p = fl.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const r = fl.rest;
    for (let i = 0; i < p.count; i++) {
      const x = r[i * 3], y = r[i * 3 + 1];
      const u = x / fl.width;
      const w = Math.sin(x * 1.5 - t * 6.5 + y * 0.4) * 0.34 + Math.sin(x * 2.7 - t * 9.1) * 0.12;
      p.setXYZ(i, x - u * 0.15 * Math.abs(w), y - u * u * 0.25, w * u);
    }
    p.needsUpdate = true;
    fl.mesh.geometry.computeVertexNormals();
  }

  private cannons(f: Frame): void {
    const t = f.t;
    let flash = 0;
    const out = new THREE.Vector3();
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i];
      const age = t - s.t;
      if (age < 0 || age > SMOKE_LIFE + 4) continue;
      const land = this.land(i, f);
      const side = this.sideOf(s, land.p);
      const local = this.model.muzzles[side][Math.min(s.gun, this.model.muzzles[side].length - 1)];
      const muzzle = this.hull.localToWorld(this.v.copy(local));
      out.set(side === 'port' ? 1 : -1, 0, 0).transformDirection(this.hull.matrixWorld).setY(0).normalize();
      // Clarão na boca + luz.
      if (age < 0.16) {
        this.fx.flash(muzzle.x + out.x * 0.8, muzzle.y, muzzle.z + out.z * 0.8, 0.9 + age * 9);
        flash = Math.max(flash, 1 - age / 0.16);
        this.flashLight.position.copy(muzzle);
        f.shake += 0.12 * (1 - age / 0.16);
      }
      this.fx.gunSmoke(muzzle.x, muzzle.y, muzzle.z, out.x, out.z, age, s.seed, { size: 1.35, life: SMOKE_LIFE, wind: WIND });
      // Bala em voo: arco do cano até o ponto de queda.
      const flight = s.land - s.t;
      if (age < flight) {
        const k = age / flight;
        const d = muzzle.distanceTo(land.p);
        const h = 2 + d * 0.06;
        this.fx.ball(muzzle.x + (land.p.x - muzzle.x) * k, muzzle.y + (land.p.y - muzzle.y) * k + 4 * h * k * (1 - k), muzzle.z + (land.p.z - muzzle.z) * k, 0.2);
      } else {
        const la = t - s.land;
        if (land.wet) this.ctx.env.splash(land.p.x, land.p.z, s.land, 1.6, `${this.id}#bala${i}`);
        this.fx.shellImpact(land.p.x, land.p.y, land.p.z, la, s.seed, land.wet);
        if (la < 1) this.ctx.env.disturb(land.p.x, land.p.z, 2 * (1 - la), 6);
        if (la < 0.4) f.shake += 0.25 * (1 - la / 0.4);
      }
    }
    if (flash <= 0 && this.te === null) this.flashLight.intensity = 0;
    else this.flashLight.intensity = flash * 120;
  }

  private burn(f: Frame, sink: number): void {
    const t = f.t;
    const level = fireLevel(f.tl, this.id, t);
    const pts = this.model.firePoints;
    const n = Math.round(level * pts.length);
    const wy = this.ctx.env.waterY;
    let lit = 0;
    for (let i = 0; i < n; i++) {
      const p = this.hull.localToWorld(this.v.copy(pts[i]));
      if (p.y < wy + 0.3) continue;
      lit++;
      const size = (0.9 + hash1(i * 3.3) * 1.1) * (0.6 + Math.min(1, level * 1.6) * 0.6);
      this.fx.flame(p.x, p.y, p.z, size, i * 7 + 1, t);
      if (i % 3 === 0) this.fx.smokeColumn(p.x, p.y + size * 1.5, p.z, { size: 1.5 + size * 0.5, height: 16 + hash1(i) * 10, seed: i * 13 + 3, t, dark: 0.92, n: 4, rate: 0.13, wind: WIND });
      if (i % 4 === 1) this.fx.embers(p.x, p.y + size, p.z, { seed: i * 5, t, n: 5, spread: 2, height: 9 });
    }
    // Velas carbonizando e caindo; casco escurecendo.
    const char = Math.min(1, level * 1.3);
    this.model.sailMat.color.copy(this.sailColor).lerp(this.charColor, char * 0.85);
    this.model.sails.forEach((s, i) => (s.visible = level < 0.78 + 0.05 * i));
    for (const m of this.model.hullMats) m.color.setScalar(1 - 0.55 * char);
    this.fireLight.position.copy(this.center).add(this.v2.set(0, 4, 0));
    this.fireLight.intensity = lit ? (40 + 25 * hash1(Math.floor(t * 10))) * Math.min(1, lit / 12) * (1 - sink * 0.6) : 0;
  }

  private explosion(f: Frame): void {
    if (this.te === null) return;
    const age = f.t - this.te;
    if (age < 0) return;
    const p = this.blastAt;
    this.fx.blast(p.x, p.y, p.z, age, { scale: 4.2, seed: 7, water: true, wood: true, wind: WIND });
    this.ctx.env.splash(p.x, p.z, this.te + 0.05, 7, `${this.id}#paiol`);
    for (let k = 0; k < 10; k++) {
      const a = hash1(k * 9.1) * Math.PI * 2, r = 14 + hash1(k * 4.3) * 26;
      this.ctx.env.splash(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, this.te + 1.2 + hash1(k * 2.2) * 2.4, 1.2 + hash1(k) * 1.4, `${this.id}#destroco${k}`);
    }
    if (age < 3) {
      this.flashLight.position.set(p.x, p.y + 8, p.z);
      this.flashLight.intensity = Math.max(this.flashLight.intensity, 700 * Math.exp(-age * 2.2));
    }
    if (age < 3) f.shake += 1.4 * (1 - age / 3);
  }

  /** Âncoras: "" (navio), flag, deck, cannons, magazine, stern, sail, bow. */
  anchor(name: string): THREE.Vector3 {
    const P = this.model.points;
    const local = (v: THREE.Vector3) => this.hull.localToWorld(v.clone());
    switch (name) {
      case 'flag': return local(P.flag);
      case 'deck': return local(P.deck);
      case 'charge': this.root.updateMatrixWorld(true); return this.charge.getWorldPosition(new THREE.Vector3());
      case 'stern': return local(P.stern);
      case 'sail': return local(P.sail);
      case 'bow': return local(P.bow);
      case 'magazine': return local(new THREE.Vector3(galleonHalf(1, 2.6) + 0.3, 2.6, 1));
      case 'cannons': {
        const m = this.model.muzzles.port;
        return local(m[Math.floor(m.length / 2)].clone().add(new THREE.Vector3(-0.6, 0.6, 0)));
      }
      default: return this.center.clone();
    }
  }
}
