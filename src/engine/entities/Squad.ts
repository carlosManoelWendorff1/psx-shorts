import * as THREE from 'three';
import type { SquadDef } from '../../episodes/schema';
import { SquadAction } from '../actions';
import { box } from '../models';
import { applyPose, buildSoldierRig, type Rig } from '../rig';
import { hash1, hashString, Rng } from '../rng';
import { rollTraits } from '../traits';
import { easings, sampleRange } from '../timeline';
import type { BuildCtx, Entity, Frame } from './types';
import { Tracers } from './Tracers';

interface BeatPlan {
  start: THREE.Vector2; // deslocamento acumulado no início do beat
  move: THREE.Vector2; // deslocamento durante o beat
  poses: string[]; // por membro
  faces: number[]; // radianos, por membro
  prevPoses: string[];
  prevFaces: number[];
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

  constructor(private readonly def: SquadDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    const flashMat = ctx.mats.basic({ color: '#fff1a8', fog: false });
    const rng = new Rng(hashString(def.id) + 3);
    for (const [mi] of def.members.entries()) {
      const traits = rollTraits(def.look, rng, def.people[mi]);
      const rig = buildSoldierRig(ctx.mats, def.camo, traits);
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
  }

  /** Pré-calcula, beat a beat, onde o grupo começa, quanto anda, e a pose/direção de cada membro. */
  private buildPlan(): void {
    const n = this.def.members.length;
    let start = new THREE.Vector2();
    let poses: string[] = new Array(n).fill('idle');
    let faces: number[] = new Array(n).fill(this.def.facing);
    for (const b of this.ctx.tl.beats) {
      const a = SquadAction.parse(b.actions[this.id] ?? {});
      const move = new THREE.Vector2(a.move?.[0] ?? 0, a.move?.[1] ?? 0);
      const prevPoses = poses, prevFaces = faces;
      // Atirando sem pose explícita: mira na variante da pose atual (em pé, agachado ou deitado).
      const aimFrom = (p: string) => (/prone|crawl/i.test(p) ? 'proneAim' : /crouch|binoculars|dig|sit/i.test(p) ? 'crouchAim' : 'aim');
      poses = poses.map((p, i) => a.poses?.[i] ?? a.pose ?? (a.firing ? aimFrom(p) : p));
      const moveFace = move.lengthSq() > 0.01 ? Math.atan2(move.x, move.y) : undefined;
      faces = faces.map((f, i) => {
        const deg = a.faces?.[i] ?? a.face;
        if (deg !== undefined) return (deg * Math.PI) / 180;
        return moveFace ?? f;
      });
      this.plan.push({ start: start.clone(), move, poses, faces, prevPoses, prevFaces });
      start = start.clone().add(move);
    }
  }

  update(f: Frame): void {
    const a = SquadAction.parse(f.tl.action(this.id, f.t));
    const plan = this.plan[f.at.beat.index];
    const hidden = a.hidden ?? this.def.defaultHidden;
    const k = easings.inOut(f.at.k);
    const offX = plan.start.x + plan.move.x * k, offZ = plan.start.y + plan.move.y * k;
    const moving = plan.move.lengthSq() > 0.01;
    const blend = Math.min(1, f.at.local / BLEND);
    const adv = sampleRange(a.advance, f.at.k);

    const firing = a.firing && !!a.target && !hidden;
    const loud = firing && !a.silent;
    const tick = Math.floor(f.t * 24);
    const muzzles: THREE.Vector3[] = [];

    this.rigs.forEach((r, i) => {
      r.root.visible = !hidden;
      const rel = this.def.members[i];
      const face = plan.prevFaces[i] + angleDiff(plan.prevFaces[i], plan.faces[i]) * blend;
      const x = this.def.pos[0] + rel[0] + offX + Math.sin(this.def.facing) * adv;
      const z = this.def.pos[2] + rel[2] + offZ + Math.cos(this.def.facing) * adv;
      r.root.position.set(x, this.ctx.heightAt(x, z) + rel[1], z);
      r.root.rotation.y = face;
      applyPose(r, plan.prevPoses[i], plan.poses[i], blend, f.t, this.phases[i], moving || typeof a.advance !== 'number');
      if (firing) r.torso.rotation.x -= hash1(tick + i * 7) * 0.05; // coice
      // Clarão no cano: grande sem supressor; pequeno com supressor (ainda visível à noite).
      const fl = this.flashes[i];
      fl.visible = firing && hash1(tick * 13 + i) > (a.silent ? 0.7 : 0.55);
      fl.scale.setScalar(a.silent ? 0.45 : 1);
      if (firing) {
        r.root.updateWorldMatrix(true, true);
        muzzles.push(r.weapon.localToWorld(r.muzzle.clone()));
      }
    });

    this.light.intensity = firing && hash1(tick) > 0.4 ? (a.silent ? 2 + 4 * f.night : 10 + 20 * f.night) : 0;
    if (muzzles.length) this.light.position.copy(muzzles[0]).add(new THREE.Vector3(0, 1, 0));
    this.tracers.update(f.t, loud ? muzzles : [], loud ? f.resolve(a.target!) : null, a.spread);
    const quiet = firing && a.silent;
    this.bullets.update(f.t, quiet ? muzzles : [], quiet ? f.resolve(a.target!) : null, a.spread, 4);
    if (loud) f.shake += 0.03;

    const c = this.rigs[0].root.position;
    this.center.set(c.x, c.y + 1.4, c.z);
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

/** Menor diferença entre dois ângulos. */
function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
