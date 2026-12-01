import * as THREE from 'three';
import { DIM } from '../anim/skeleton';
import { seatOf } from '../ride';
import type { SquadDef } from '../../episodes/schema';
import { SquadAction } from '../actions';
import { aimAt, combatAgenda, lastShotBefore, recoilOf, type ShotEvent } from '../combat';
import { box } from '../models';
import { personMatrix, terrainTilt, type PoseMix } from '../anim/animator';
import type { AnimCtx } from '../anim/poses';
import { buildSoldierRig, setPose, type Rig } from '../rig';
import { hash1, hashString, Rng } from '../rng';
import { rollTraits } from '../traits';
import { easings, sampleRange } from '../timeline';
import type { BuildCtx, Entity, Frame } from './types';
import { Puffs } from './Puffs';
import { Streaks, Tracers } from './Tracers';

/** O que o `update` resolveu para cada membro (o `lateUpdate` refaz a pose com a mira). */
interface MemberState {
  mix: PoseMix;
  ctx: AnimCtx;
  x: number;
  y: number;
  z: number;
  face: number;
  lie: number;
}

interface BeatPlan {
  start: THREE.Vector2; // deslocamento acumulado no início do beat
  move: THREE.Vector2; // deslocamento durante o beat
  poses: string[]; // por membro
  faces: number[]; // radianos, por membro
  prevPoses: string[];
  prevFaces: number[];
  /** Metros andados até o início do beat (dirige as passadas sem patinar). */
  dist0: number;
  /** Quando a pose atual / anterior de cada membro começou (para clipes como recarga e mortes). */
  poseStart: number[];
  prevPoseStart: number[];
  /** Arremesso neste beat (ver `SquadAction.launch`). */
  launch?: { height: number; spin: number; time: number; at: number };
}

const BLEND = 0.6; // segundos de transição entre poses

/**
 * Esquadrão moderno com soldados articulados: posam, andam, rastejam, miram, cavam, observam.
 * As ordens por beat (pose, move, face) acumulam e se misturam suavemente entre os beats.
 */
export class Squad implements Entity {
  readonly id: string;
  private readonly rigs: Rig[] = [];
  private readonly flashes: THREE.Mesh[] = [];
  private readonly tracers: Tracers;
  /** Balas de arma com supressor: riscos curtos e discretos. */
  private readonly bullets: Tracers;
  private readonly light = new THREE.PointLight('#ffd27a', 0, 30, 1.2);
  private readonly center = new THREE.Vector3();
  private readonly plan: BeatPlan[] = [];
  private readonly phases: number[] = [];
  private readonly tmp = new THREE.Vector3();
  private readonly spinA = new THREE.Matrix4();
  private readonly spinB = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  /** Tiro mirado: disparos de cada membro por beat ("beat#membro"), riscos das balas e poeira dos erros. */
  private readonly shots = new Map<string, ShotEvent[]>();
  private readonly combatBeats = new Set<number>();
  private readonly streaks: Streaks;
  private readonly quietStreaks: Streaks;
  private readonly dust: Puffs;
  private readonly state: MemberState[] = [];
  private hiddenNow = false;

  constructor(private readonly def: SquadDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    const flashMat = ctx.mats.basic({ color: '#fff1a8', fog: false });
    const rng = new Rng(hashString(def.id) + 3);
    for (const [mi] of def.members.entries()) {
      const traits = rollTraits(def.look, rng, def.people[mi]);
      const rig = buildSoldierRig(ctx.mats, def.camo, traits, def.kit, def.patch);
      const flash = new THREE.Mesh(box(0.3, 0.3, 0.3), flashMat);
      flash.position.copy(rig.muzzle).add(new THREE.Vector3(0, 0, 0.15));
      flash.visible = false;
      rig.weapon.add(flash);
      ctx.scene.add(rig.root);
      this.rigs.push(rig);
      this.flashes.push(flash);
      this.phases.push(hash1(mi * 7.7) * 10);
    }
    this.tracers = new Tracers(ctx.scene, 36);
    this.bullets = new Tracers(ctx.scene, 10, '#cfd8b8');
    ctx.scene.add(this.light);
    this.buildPlan();
    for (const e of combatAgenda(ctx.entities, ctx.tl).byShooter.get(this.id) ?? []) {
      const k = `${e.beat}#${e.member}`;
      if (!this.shots.has(k)) this.shots.set(k, []);
      this.shots.get(k)!.push(e);
      this.combatBeats.add(e.beat);
    }
    // Bala com supressor: risco mais apagado, mas visível.
    this.streaks = new Streaks(ctx.scene, '#ffe08a', 0.04);
    this.quietStreaks = new Streaks(ctx.scene, '#b9c4a0', 0.03);
    this.dust = new Puffs(ctx.scene, ctx.mats, 'dust', '#7d6e52', 48);
  }

  /** Pré-calcula, beat a beat, onde o grupo começa, quanto anda, e a pose/direção de cada membro. */
  private buildPlan(): void {
    const n = this.def.members.length;
    let start = new THREE.Vector2();
    let poses: string[] = new Array(n).fill('idle');
    let faces: number[] = new Array(n).fill(this.def.facing);
    let starts: number[] = new Array(n).fill(0);
    let dist = 0;
    for (const b of this.ctx.tl.beats) {
      const a = SquadAction.parse(b.actions[this.id] ?? {});
      const move = new THREE.Vector2(a.launch?.to[0] ?? a.move?.[0] ?? 0, a.launch?.to[1] ?? a.move?.[1] ?? 0);
      const prevPoses = poses, prevFaces = faces;
      // Atirando sem pose explícita: mira na variante da pose atual (em pé, agachado ou deitado).
      const aimFrom = (p: string) => (/prone|crawl/i.test(p) ? 'proneAim' : /crouch|binoculars|dig|sit/i.test(p) ? 'crouchAim' : /^death/.test(p) ? p : 'aim');
      poses = poses.map((p, i) => a.poses?.[i] ?? a.pose ?? (a.firing || a.engage ? aimFrom(p) : p));
      // Arremessado voa de costas: olha para trás do movimento.
      const moveFace = move.lengthSq() > 0.01 ? Math.atan2(move.x, move.y) + (a.launch ? Math.PI : 0) : undefined;
      faces = faces.map((f, i) => {
        const deg = a.faces?.[i] ?? a.face;
        if (deg !== undefined) return (deg * Math.PI) / 180;
        return moveFace ?? f;
      });
      const prevStarts = starts;
      starts = poses.map((p, i) => (p === prevPoses[i] ? prevStarts[i] : b.start));
      this.plan.push({ start: start.clone(), move, poses, faces, prevPoses, prevFaces, dist0: dist, poseStart: starts, prevPoseStart: prevStarts, launch: a.launch });
      start = start.clone().add(move);
      const adv = a.advance;
      dist += move.length() + (typeof adv === 'number' ? 0 : Math.abs(adv[1] - adv[0]));
    }
  }

  update(f: Frame): void {
    const a = SquadAction.parse(f.tl.action(this.id, f.t));
    const plan = this.plan[f.at.beat.index];
    const hidden = a.hidden ?? this.def.defaultHidden;
    const L = plan.launch;
    const lu = L ? Math.min(1, Math.max(0, (f.at.local - L.at) / L.time)) : 0;
    const k = L ? lu : easings.inOut(f.at.k);
    const offX = plan.start.x + plan.move.x * k, offZ = plan.start.y + plan.move.y * k;
    const moving = !L && plan.move.lengthSq() > 0.01;
    const blend = Math.min(1, f.at.local / BLEND);
    const adv = sampleRange(a.advance, f.at.k);

    // Tiro mirado (agenda de combate): coice/clarão só nos disparos; mira e balas no `lateUpdate`.
    const combat = this.combatBeats.has(f.at.beat.index) && !hidden;
    const firing = !combat && a.firing && !!a.target && !hidden;
    this.hiddenNow = hidden;
    if (combat) this.light.intensity = 0;
    const loud = firing && !a.silent;
    const tick = Math.floor(f.t * 24);
    const muzzles: THREE.Vector3[] = [];

    const advDist = typeof a.advance === 'number' ? 0 : Math.abs(sampleRange(a.advance, f.at.k) - a.advance[0]);
    const dist = plan.dist0 + plan.move.length() * k + advDist;
    const walking = moving || typeof a.advance !== 'number';
    // Coice: um pulso por disparo de cada membro (rajadas desencontradas).
    const perMember = Math.max(0.3, a.rate / this.rigs.length);

    this.rigs.forEach((r, i) => {
      r.root.visible = !hidden;
      const rel = this.def.members[i];
      let face = plan.prevFaces[i] + angleDiff(plan.prevFaces[i], plan.faces[i]) * blend;
      let x = this.def.pos[0] + rel[0] + offX + Math.sin(this.def.facing) * adv;
      let z = this.def.pos[2] + rel[2] + offZ + Math.cos(this.def.facing) * adv;
      let rideY: number | undefined;
      const seat = a.ride ? seatOf(f, a.ride, i) : null;
      if (seat) {
        // Embarcado: sentado na borda (tubo), olhando para o meio do bote.
        x = seat.x; z = seat.z; rideY = seat.y - DIM.hipY + 0.12;
        face = seat.inward;
      }
      const ph = this.phases[i];
      const shot = firing ? (f.t * perMember + hash1(i * 3.1)) % 1 : 1;
      let recoil = firing ? Math.max(0, 1 - shot * 6) : 0;
      let flash = firing && recoil > 0.3;
      if (combat) {
        const last = lastShotBefore(this.shots.get(`${f.at.beat.index}#${i}`) ?? [], f.t);
        const age = last ? f.t - last.t : Infinity;
        recoil = recoilOf(age);
        flash = age < 1 / 15; // dois quadros a 30 fps, só no disparo
        if (flash) this.light.intensity = a.silent ? 2 + 4 * f.night : 10 + 20 * f.night;
      }
      const changed = plan.prevPoses[i] !== plan.poses[i];
      const mix: PoseMix = { from: plan.prevPoses[i], to: plan.poses[i], k: changed ? blend : 1, tauFrom: f.t - plan.prevPoseStart[i] };
      const actx: AnimCtx = { t: f.t, ph, dist, moving: walking, tau: f.t - plan.poseStart[i], w: r.spec, H: r.H, recoil, side: hash1(i * 5.3) > 0.5 ? 1 : -1 };
      const solved = setPose(r, mix, actx);
      // Deitado: o corpo acompanha a inclinação do terreno.
      const tilt = solved.lie > 0.01 ? terrainTilt(this.ctx.heightAt, x, z, face) : ZERO2;
      this.pos.set(x, rideY ?? (this.def.absolute ? this.def.pos[1] : this.ctx.heightAt(x, z)) + rel[1], z);
      if (L) this.pos.y += 4 * L.height * lu * (1 - lu);
      personMatrix(r.root.matrix, this.pos, face, tilt, solved.lie, r.root.scale);
      if (L && lu > 0 && lu < 1) {
        // Cambalhota em torno do quadril durante o voo.
        const ang = L.spin * Math.PI * 2 * lu;
        r.root.matrix.multiply(this.spinA.makeTranslation(0, 1, 0)).multiply(this.spinB.makeRotationX(ang)).multiply(this.spinA.makeTranslation(0, -1, 0));
      }
      r.root.matrix.decompose(r.root.position, r.root.quaternion, r.root.scale);
      this.state[i] = { mix, ctx: actx, x, y: this.pos.y, z, face, lie: solved.lie };
      // Clarão no cano: grande sem supressor; pequeno com supressor (ainda visível à noite).
      const fl = this.flashes[i];
      fl.visible = flash;
      fl.scale.setScalar(a.silent ? 0.45 : 1);
      if (firing) {
        r.root.updateWorldMatrix(true, true);
        muzzles.push(r.weapon.localToWorld(r.muzzle.clone()));
      }
    });

    if (!combat) this.light.intensity = firing && hash1(tick) > 0.4 ? (a.silent ? 2 + 4 * f.night : 10 + 20 * f.night) : 0;
    else {
      const lit = this.flashes.findIndex((fl) => fl.visible);
      if (lit >= 0) muzzles.push(this.rigs[lit].weapon.localToWorld(this.rigs[lit].muzzle.clone()));
    }
    if (muzzles.length) this.light.position.copy(muzzles[0]).add(new THREE.Vector3(0, 1, 0));
    this.tracers.update(f.t, loud ? muzzles : [], loud ? f.resolve(a.target!) : null, a.spread);
    const quiet = firing && a.silent;
    this.bullets.update(f.t, quiet ? muzzles : [], quiet ? f.resolve(a.target!) : null, a.spread, 4);
    if (loud) f.shake += 0.03;

    const c = this.rigs[0].root.position;
    this.center.set(c.x, c.y + 1.4, c.z);
  }

  /**
   * Mira de verdade: com todas as entidades já posicionadas, aponta a arma de quem atira para a âncora VIVA do alvo
   * (troca de alvo suave depois de cada abate) e desenha as balas saindo do cano, ao longo do cano.
   */
  lateUpdate(f: Frame): void {
    this.streaks.begin();
    this.quietStreaks.begin();
    this.dust.begin();
    const bi = f.at.beat.index;
    if (this.combatBeats.has(bi) && !this.hiddenNow) {
      this.rigs.forEach((r, i) => {
        const evs = this.shots.get(`${bi}#${i}`);
        if (evs) this.aimMember(f, r, i, evs);
      });
    }
    // Poeira onde os tiros errados batem (também no beat seguinte, se a bala chega depois do corte).
    for (const b of [bi - 1, bi]) {
      if (b < 0) continue;
      for (let i = 0; i < this.rigs.length; i++)
        for (const e of this.shots.get(`${b}#${i}`) ?? []) {
          if (e.hit || f.t < e.hitAt || f.t > e.hitAt + this.dust.life) continue;
          this.tmp.set(e.to[0], this.ctx.heightAt(e.to[0], e.to[2]) + 0.05, e.to[2]);
          this.dust.emit(f.t, e.hitAt, this.tmp, UP, e.seed, 0.8);
        }
    }
    this.streaks.end();
    this.quietStreaks.end();
    this.dust.end();
  }

  private readonly aimP = new THREE.Vector3();
  private readonly aimQ = new THREE.Vector3();
  private readonly inv = new THREE.Matrix4();
  private readonly mz = new THREE.Vector3();
  private readonly dz = new THREE.Vector3();

  /** Arma em uso: a pistola (objeto de mão) nas poses de pistola, senão o fuzil. */
  private gun(r: Rig, mix: PoseMix): { obj: THREE.Object3D; mz: THREE.Vector3 } {
    return mix.to === 'pistolAim' ? { obj: r.prop, mz: r.propMuzzle } : { obj: r.weapon, mz: r.muzzle };
  }

  private aimMember(f: Frame, r: Rig, i: number, evs: ShotEvent[]): void {
    const st = this.state[i];
    const aim = aimAt(evs, f.t);
    if (!st || !aim) return;
    const P = this.aimP.copy(f.resolve(aim.a.aim));
    if (aim.k > 0) P.lerp(this.aimQ.copy(f.resolve(aim.b.aim)), aim.k);
    // Alvo fora do arco da arma: o corpo gira junto (deitado gira pouco).
    const low = st.lie > 0.5;
    const bearing = Math.atan2(P.x - st.x, P.z - st.z);
    const diff = angleDiff(st.face, bearing);
    const lim = low ? 0.35 : 0.75;
    const face = Math.abs(diff) > lim ? st.face + diff - Math.sign(diff) * lim : st.face;
    const tilt = st.lie > 0.01 ? terrainTilt(this.ctx.heightAt, st.x, st.z, face) : ZERO2;
    this.pos.set(st.x, st.y, st.z);
    let yaw = 0, pitch = 0;
    const ctx: AnimCtx = { ...st.ctx };
    for (let it = 0; it < 3; it++) {
      ctx.aimYaw = yaw;
      ctx.aimPitch = pitch;
      setPose(r, st.mix, ctx);
      personMatrix(r.root.matrix, this.pos, face, tilt, st.lie, r.root.scale);
      r.root.matrix.decompose(r.root.position, r.root.quaternion, r.root.scale);
      r.root.updateMatrixWorld(true);
      if (it === 2) break;
      // Tudo no espaço do modelo: boca do cano, direção do cano e o alvo.
      const g = this.gun(r, st.mix);
      const W = g.obj.matrix;
      this.mz.copy(g.mz).applyMatrix4(W);
      this.dz.setFromMatrixColumn(W, 2).normalize();
      const v = this.tmp.copy(P).applyMatrix4(this.inv.copy(r.root.matrixWorld).invert()).sub(this.mz);
      yaw += angleDiff(Math.atan2(this.dz.x, this.dz.z), Math.atan2(v.x, v.z));
      pitch += Math.atan2(v.y, Math.hypot(v.x, v.z)) - Math.atan2(this.dz.y, Math.hypot(this.dz.x, this.dz.z));
      yaw = Math.max(-1.2, Math.min(1.2, yaw));
      pitch = Math.max(-0.9, Math.min(0.9, pitch));
    }
    // Balas em voo: saem da boca do cano e andam AO LONGO do cano até o alvo.
    const g = this.gun(r, st.mix);
    const mw = g.obj.localToWorld(this.mz.copy(g.mz));
    const dw = this.dz.set(0, 0, 1).transformDirection(g.obj.matrixWorld);
    // Clarão na boca da arma em uso (pistola ou fuzil).
    const fl = this.flashes[i];
    if (fl.parent !== g.obj) { g.obj.add(fl); fl.position.copy(g.mz).add(new THREE.Vector3(0, 0, 0.12)); fl.scale.setScalar(g.obj === r.prop ? 0.3 : 0.45); }
    for (const e of evs) {
      if (f.t < e.t || f.t > Math.max(e.hitAt, e.t + 0.034)) continue;
      const end = e.hit ? this.aimQ.copy(f.resolve(e.aim)) : this.aimQ.set(e.to[0], this.ctx.heightAt(e.to[0], e.to[2]), e.to[2]);
      const L = Math.max(0.5, end.sub(mw).dot(dw));
      const p = Math.min(1, (f.t - e.t) / Math.max(1e-3, e.hitAt - e.t));
      const len = e.silent ? 1.6 : 2.6;
      const head = this.aimP.copy(mw).addScaledVector(dw, Math.max(0.15, L * p));
      const tail = this.aimQ.copy(mw).addScaledVector(dw, Math.max(0, L * p - len));
      (e.silent ? this.quietStreaks : this.streaks).add(tail, head);
    }
  }

  /** Âncoras: "" (centro do grupo), "m0", "m0.head" (rosto), "m0.weapon" (arma)... */
  anchor(name: string): THREE.Vector3 {
    const m = /^m(\d+)(?:\.(head|eyes|weapon))?$/.exec(name);
    if (!m) {
      // Centro real do grupo (média dos membros).
      const sum = new THREE.Vector3();
      for (const r of this.rigs) sum.add(r.root.position);
      return this.tmp.copy(sum.divideScalar(this.rigs.length)).add(new THREE.Vector3(0, 1.2, 0));
    }
    const r = this.rigs[Math.min(this.rigs.length - 1, Number(m[1]))];
    r.root.updateWorldMatrix(true, true);
    if (m[2] === 'head') return this.tmp.copy(r.face).applyMatrix4(r.head.matrixWorld);
    // Olhos: logo à frente do rosto (e do binóculo), para a câmera em primeira pessoa.
    if (m[2] === 'eyes') return this.tmp.copy(r.face).add(new THREE.Vector3(0, 0.04, 0.42)).applyMatrix4(r.head.matrixWorld);
    if (m[2] === 'weapon') return this.tmp.copy(r.muzzle).multiplyScalar(0.4).applyMatrix4(r.weapon.matrixWorld);
    return this.tmp.set(0, 1.2, 0).applyMatrix4(r.root.matrixWorld);
  }

  vars(): Record<string, number> {
    return { count: this.def.members.length };
  }
}

const ZERO2: [number, number] = [0, 0];
const UP = new THREE.Vector3(0, 1, 0);

/** Menor diferença entre dois ângulos. */
function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
