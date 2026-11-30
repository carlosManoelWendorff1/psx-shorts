import * as THREE from 'three';
import type { ArmyDef } from '../../episodes/schema';
import { ArmyAction, FLIGHT, volleyTimes, type Event } from '../actions';
import { ARQ_RAISE, ARQ_RECOVER, ARQ_RELOAD, combatAgenda, DEATH_CONTACT, lastShotBefore, type DeathName, type ShotEvent } from '../combat';
import type { PoseMix } from '../anim/animator';
import { Puffs } from './Puffs';
import { archerParts, arrowGeo, bannerPart, box, cavalryParts, cyl, knightParts, merge, type FaceRoles, type Part } from '../models';
import { rollTraits, type Traits } from '../traits';
import { personMatrix, solveMix, terrainTilt } from '../anim/animator';
import { seatOf } from '../ride';
import { civilianBody, conquistadorBody, pirateBody, type Role } from '../anim/bodies';
import { ARQUEBUS, DEATHS } from '../anim/poses';
import { B, newSolved, type Solved } from '../anim/skeleton';
import { hash1, hashString, Rng } from '../rng';
import type { BuildCtx, Entity, Frame } from './types';

interface Soldier {
  x: number;
  z0: number;
  phase: number;
  yaw: number;
  dieAt: number;
  traits: Traits;
  /** Morte por tiro (agenda de combate): variante, lado e direção da bala (horizontal, unitária). */
  shot?: { death: DeathName; side: 1 | -1; dx: number; dz: number };
  /** Arremessado (`fling`): instante, ponto de partida, velocidade e duração do voo; cai em (landX, landZ). */
  fling?: { t: number; x: number; z: number; vx: number; vy: number; vz: number; T: number; spin: number };
  landX?: number;
  landZ?: number;
}

/** Argumentos do último `updateRigged` de cada soldado (o `lateUpdate` refaz a pose com a mira). */
interface RigArgs {
  /** x da raiz quando não é o da formação (embarcado). */
  x?: number;
  z: number;
  y: number;
  yaw: number;
  hidden: boolean;
  dead: boolean;
  marching: boolean;
  off: number;
  torch: boolean;
  /** Arremessado: giro em torno do quadril (radianos). */
  spin?: number;
}

/** Cores de camiseta dos civis. */
const SHIRTS = ['#c23b2e', '#2e5f9e', '#e0b23a', '#3d8b4f', '#e8e4da', '#7a3d8f', '#e07a2e', '#2a2a2e', '#d65a8a', '#4fa3b8'];
const G = 9.8;

const STEP = 1 / 60;
/** Quanto tempo a flecha fica cravada no chão depois de cair. */
const STUCK = 1.6;

/** Exército em formação, instanciado (milhares de soldados em poucas chamadas de desenho). */
export class Army implements Entity {
  readonly id: string;
  private readonly soldiers: Soldier[] = [];
  private readonly parts: THREE.InstancedMesh[];
  private readonly banners?: THREE.InstancedMesh;
  private readonly bannerIdx: number[] = [];
  private readonly torchIdx: number[] = [];
  private readonly torchStick: THREE.InstancedMesh;
  private readonly torchFlame: THREE.InstancedMesh;
  private readonly pools?: THREE.InstancedMesh;
  private readonly arrows?: THREE.InstancedMesh;
  private readonly volleys: Event[];
  private readonly light = new THREE.PointLight('#ff8a3a', 0, 45, 1.2);
  private readonly offset: Float32Array;
  /** Deslocamento por soldado (só quando algum beat usa `stopAt`: cada um para num lugar). */
  private offs?: Float32Array[];
  private readonly actionCache = new Map<number, ArmyAction>();
  private readonly spacing: number;
  private readonly cavalry: boolean;
  private alive = 0;
  private roles?: FaceRoles;
  private headLocal!: THREE.Vector3;
  private weaponLocal!: THREE.Vector3;
  private partMask: Uint8Array[] = [];
  private readonly zero = new THREE.Matrix4().makeScale(0, 0, 0);
  /** Índices dos soldados da frente para trás (pela posição inicial). */
  private byFront: number[] = [];
  /** Matriz do mundo de cada soldado (raiz, nos pés). */
  private rootM: THREE.Matrix4[] = [];
  /** Soldados articulados: osso de cada parte, e matrizes da cabeça/arma/tronco/mão por soldado (âncoras, poças, tochas). */
  private rigged = false;
  private partBone: number[] = [];
  private skinParts: number[] = [];
  private shirtParts: number[] = [];
  private headM: THREE.Matrix4[] = [];
  private weaponM: THREE.Matrix4[] = [];
  private torsoM: THREE.Matrix4[] = [];
  private handLM: THREE.Matrix4[] = [];
  private readonly solved: Solved = newSolved();
  /** Por beat: pose efetiva, quando começou e a pose anterior. */
  private beatPose: { pose: string; start: number; prev: string; prevStart: number }[] = [];
  private readonly tilt: [number, number] = [0, 0];
  private torchSet = new Set<number>();
  /** Combate: sustos (instantes) por soldado, disparos de arcabuz por soldado, tiros recebidos e mortes por tiro. */
  private startles: number[][] = [];
  private fire = new Map<number, ShotEvent[]>();
  private hitsOn: ShotEvent[] = [];
  private shotDeaths: { t: number; victim: number; death: DeathName }[] = [];
  private muzzleLocal = new THREE.Vector3(0, 0.085, 0.98);
  private args: (RigArgs | undefined)[] = [];
  private readonly blood: Puffs;
  private readonly dust: Puffs;
  private readonly smoke: Puffs;
  private readonly flash: Puffs;
  private readonly flashLight = new THREE.PointLight('#ffc070', 0, 30, 1.4);

  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly out = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private static readonly FWD = new THREE.Vector3(0, 0, 1);

  constructor(private readonly def: ArmyDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    this.cavalry = def.unit === 'cavalry';
    this.spacing = def.spacing ?? (this.cavalry ? 2.4 : 1.4);
    const rng = new Rng(hashString(def.id));
    const N = def.spots ? def.spots.length : def.cols * def.rows;

    if (def.spots)
      for (const sp of def.spots)
        this.soldiers.push({
          x: sp[0],
          z0: sp[1],
          phase: rng.next() * Math.PI * 2,
          yaw: ((sp[2] ?? 0) * Math.PI) / 180 - def.yaw,
          dieAt: Infinity,
          traits: rollTraits(def.look, rng),
        });
    else for (let r = 0; r < def.rows; r++)
      for (let c = 0; c < def.cols; c++)
        this.soldiers.push({
          x: def.front[0] + (c - (def.cols - 1) / 2) * this.spacing + rng.range(-0.25, 0.25),
          z0: def.front[2] - r * this.spacing * (this.cavalry ? 1.4 : 1.15) + rng.range(-0.25, 0.25),
          phase: rng.next() * Math.PI * 2,
          yaw: rng.range(-0.12, 0.12),
          dieAt: Infinity,
          traits: rollTraits(def.look, rng),
        });

    let parts: Part[];
    this.rigged = def.unit === 'conquistador' || def.unit === 'pirate' || def.unit === 'civil';
    if (this.rigged) {
      // Articulado: uma InstancedMesh por parte, cada uma presa a um osso.
      const body = def.unit === 'pirate' ? pirateBody(ctx.mats, def, def.look.head) : def.unit === 'civil' ? civilianBody(ctx.mats, def.look.head) : conquistadorBody(ctx.mats, def, def.look.head);
      parts = body.parts.map((p) => ({ geo: p.geo, mat: p.mat }));
      this.partBone = body.parts.map((p) => p.bone);
      const idx = (r: Role) => { const i = body.parts.findIndex((p) => p.role === r); return i < 0 ? undefined : i; };
      this.roles = { skin: idx('skin')!, helmet: idx('helmet'), hair: idx('hair'), beard: idx('beard'), mustache: idx('mustache'), bandana: idx('bandana'), patch: idx('patch'), earring: idx('earring') };
      this.skinParts = body.parts.flatMap((p, i) => (p.role === 'skin' ? [i] : []));
      this.shirtParts = body.parts.flatMap((p, i) => (p.role === 'shirt' ? [i] : []));
      this.headLocal = body.face;
      this.weaponLocal = body.muzzle.clone().multiplyScalar(0.4);
      this.muzzleLocal = body.muzzle.clone();
      const m = () => new THREE.Matrix4();
      this.soldiers.forEach(() => { this.headM.push(m()); this.weaponM.push(m()); this.torsoM.push(m()); this.handLM.push(m()); });
    } else {
      parts = def.unit === 'cavalry' ? cavalryParts(ctx.mats, def) : def.unit === 'archers' ? archerParts(ctx.mats, def) : knightParts(ctx.mats, def);
      this.headLocal = new THREE.Vector3(0, this.cavalry ? 2.9 : 1.87, 0.1);
      this.weaponLocal = new THREE.Vector3(0.55, this.cavalry ? 2.4 : 1.6, 0.6);
    }
    this.parts = parts.map((p) => this.instanced(p.geo, p.mat, N));
    // Traços por pessoa: quais partes aparecem e de que cor.
    this.partMask = this.parts.map(() => new Uint8Array(N).fill(1));
    if (this.roles) {
      const r = this.roles, col = new THREE.Color();
      this.soldiers.forEach((sd, i) => {
        const t = sd.traits;
        for (const k of this.skinParts.length ? this.skinParts : [r.skin]) this.parts[k].setColorAt(i, col.set(t.skin));
        for (const k of [r.hair, r.beard, r.mustache]) if (k !== undefined) this.parts[k].setColorAt(i, col.set(t.hair));
        if (this.shirtParts.length) {
          // Civis: camiseta e boné de cores variadas.
          for (const k of this.shirtParts) this.parts[k].setColorAt(i, col.set(SHIRTS[Math.floor(hash1(i * 5.7 + 2) * SHIRTS.length)]));
          if (r.helmet !== undefined) this.parts[r.helmet].setColorAt(i, col.set(SHIRTS[Math.floor(hash1(i * 3.1 + 9) * SHIRTS.length)]));
        }
        if (r.helmet !== undefined) this.partMask[r.helmet][i] = t.helmet ? 1 : 0;
        if (r.hair !== undefined) this.partMask[r.hair][i] = t.helmet && r.bandana === undefined ? 0 : 1;
        if (r.beard !== undefined) this.partMask[r.beard][i] = t.beard ? 1 : 0;
        if (r.mustache !== undefined) this.partMask[r.mustache][i] = t.mustache || t.beard ? 1 : 0;
        if (r.bandana !== undefined) this.partMask[r.bandana][i] = t.helmet ? 0 : 1;
        if (r.patch !== undefined) this.partMask[r.patch][i] = t.patch ? 1 : 0;
        if (r.earring !== undefined) this.partMask[r.earring][i] = t.earring ? 1 : 0;
      });
    }

    if (def.bannerEvery > 0) {
      for (let i = 0; i < N; i += def.bannerEvery) this.bannerIdx.push(i);
      const b = bannerPart(ctx.mats, def);
      this.banners = this.instanced(b.geo, b.mat, this.bannerIdx.length);
    }

    for (let i = 0; i < N; i += Math.max(1, def.torchEvery)) this.torchIdx.push(i);
    this.torchSet = new Set(this.torchIdx);
    this.torchStick = this.instanced(merge([cyl(0.04, 1.2, 0, 0, 0, 4)]), ctx.mats.lambert({ color: '#3a2716' }), this.torchIdx.length);
    this.torchFlame = this.instanced(box(0.22, 0.32, 0.22), ctx.mats.basic({ color: '#ffb347' }), this.torchIdx.length);

    if (def.gore) {
      const pool = new THREE.CircleGeometry(0.8, 6).rotateX(-Math.PI / 2);
      this.pools = this.instanced(pool, ctx.mats.basic({ color: '#2e0505' }), N);
    }

    this.soldiers.forEach(() => this.rootM.push(new THREE.Matrix4()));
    // Pose de cada beat (soldados articulados): explícita, ou marcha/corrida quando anda, ou parado.
    let cur = { pose: 'idle', start: 0, prev: 'idle', prevStart: 0 };
    for (const b of ctx.tl.beats) {
      const a = ArmyAction.parse(b.actions[def.id] ?? {});
      const sp = Math.abs(a.speed);
      const pose = a.pose ?? (a.ride ? 'row' : sp > 0.01 ? (sp > 2.6 ? 'run' : 'march') : 'idle');
      if (pose !== cur.pose) cur = { pose, start: b.start, prev: cur.pose, prevStart: cur.start };
      this.beatPose.push({ ...cur });
    }

    this.volleys = volleyTimes(ctx.tl, def.id);
    if (this.volleys.length) {
      const maxArrows = Math.max(...this.volleys.map((v) => this.action(v.t).volley?.arrows ?? 0));
      const concurrent = Math.ceil((FLIGHT + STUCK) / 1.5) + 1;
      this.arrows = this.instanced(arrowGeo(), ctx.mats.lambert({ color: '#2a2016' }), maxArrows * concurrent);
    }
    ctx.scene.add(this.light);
    ctx.scene.add(this.flashLight);
    this.blood = new Puffs(ctx.scene, ctx.mats, 'blood', '#4a0b08', 40);
    this.dust = new Puffs(ctx.scene, ctx.mats, 'dust', '#7a6a4e', 48);
    this.smoke = new Puffs(ctx.scene, ctx.mats, 'smoke', '#e6e4dc', 54);
    this.flash = new Puffs(ctx.scene, ctx.mats, 'flash', '#ffd27a', 12);

    // Pré-calcula o deslocamento acumulado (integra as velocidades do roteiro).
    const steps = Math.ceil(ctx.tl.duration / STEP) + 2;
    this.offset = new Float32Array(steps);
    let z = 0;
    for (let i = 0; i < steps; i++) {
      this.offset[i] = z;
      z += this.action(i * STEP).speed * STEP;
    }
    if (ctx.tl.beats.some((b) => ArmyAction.parse(b.actions[def.id] ?? {}).stopAt !== undefined)) {
      // Cada soldado anda até a linha `stopAt` (mais uma folga só dele) e para ali: a multidão se amontoa.
      this.offs = this.soldiers.map((sd, k) => {
        const o = new Float32Array(steps);
        let d = 0;
        const gap = 0.6 + hash1(k * 2.3 + 5) * 3.2;
        for (let i = 0; i < steps; i++) {
          o[i] = d;
          const a = this.action(i * STEP);
          let nz = sd.z0 + d + a.speed * STEP;
          if (a.stopAt !== undefined) {
            if (a.speed < 0) nz = Math.max(nz, Math.min(sd.z0 + d, a.stopAt + gap));
            else if (a.speed > 0) nz = Math.min(nz, Math.max(sd.z0 + d, a.stopAt - gap));
          }
          d = nz - sd.z0;
        }
        return o;
      });
    }

    // Quem cai e quando: sempre entre os da frente, de forma determinística.
    // Frente = lado para onde o exército olha (+z normalmente; -z se yaw ≈ π).
    const dirSign = Math.cos(def.yaw) < 0 ? -1 : 1;
    const order = def.spots
      ? this.soldiers.map((_, i) => i) // guardas soltos: caem na ordem da lista
      : this.soldiers.map((_, i) => i).sort((a, b) => dirSign * (this.soldiers[b].z0 - this.soldiers[a].z0));
    this.byFront = [...order];
    // Mortes por TIRO (agenda de combate): cada soldado cai quando a bala que o matou chega.
    const agenda = combatAgenda(ctx.entities, ctx.tl);
    const shotDead = new Set<number>();
    for (const d of agenda.deaths.get(def.id) ?? []) {
      const sd = this.soldiers[d.victim];
      if (!sd || shotDead.has(d.victim)) continue;
      shotDead.add(d.victim);
      const dx = d.to[0] - d.from[0], dz = d.to[2] - d.from[2], L = Math.hypot(dx, dz) || 1;
      sd.dieAt = d.t;
      sd.shot = { death: d.death, side: d.side, dx: dx / L, dz: dz / L };
      this.shotDeaths.push({ t: d.t, victim: d.victim, death: d.death });
    }
    this.hitsOn = agenda.hits.get(def.id) ?? [];
    for (const e of agenda.byShooter.get(def.id) ?? []) {
      if (!this.fire.has(e.member)) this.fire.set(e.member, []);
      this.fire.get(e.member)!.push(e);
    }
    // Sustos: quem leva um tiro de raspão se encolhe; quem está perto de alguém que cai também.
    this.startles = this.soldiers.map(() => []);
    for (const h of this.hitsOn) if (!h.kill) this.startles[h.victim]?.push(h.hitAt);
    for (const d of this.shotDeaths) {
      const v = this.soldiers[d.victim];
      this.soldiers.forEach((o, j) => {
        if (j === d.victim) return;
        const react = d.t + 0.3 + hash1(j * 3.3 + d.t) * 0.35;
        if (o.dieAt <= react) return;
        if (Math.hypot(o.x - v.x, o.z0 - v.z0) < 10) this.startles[j].push(react);
      });
    }
    this.planFlings(steps, rng);
    for (const l of this.startles) l.sort((a, b) => a - b);
    // As mortes antigas (killsPerSec / kill) escolhem entre os que não foram baleados.
    for (let k = order.length - 1; k >= 0; k--) if (shotDead.has(order[k])) order.splice(k, 1);
    // Momentos das mortes: taxa contínua (killsPerSec) + quantidades exatas por beat (kill: N).
    const deaths: number[] = [];
    let acc = 0;
    for (let i = 0; i < steps; i++) {
      acc += this.action(i * STEP).killsPerSec * STEP;
      while (acc >= 1) { deaths.push(i * STEP + rng.next() * STEP); acc -= 1; }
    }
    for (const b of ctx.tl.beats) {
      const n = ArmyAction.parse(b.actions[def.id] ?? {}).kill ?? 0;
      for (let j = 0; j < n; j++) deaths.push(b.start + b.duration * (0.45 + (0.4 * (j + 0.5)) / n));
    }
    deaths.sort((a, b) => a - b);
    deaths.forEach((t, idx) => {
      if (idx >= order.length) return;
      if (this.soldiers[order[idx]].shot) return;
      // Formação: cai alguém aleatório entre os da frente. Guardas soltos: na ordem da lista.
      if (!def.spots) {
        const pick = idx + rng.int(Math.min(60, order.length - idx));
        [order[idx], order[pick]] = [order[pick], order[idx]];
      }
      this.soldiers[order[idx]].dieAt = t;
    });
  }

  /** Chão dos pés: o convés (`elevation`) ou o terreno. */
  private groundY(x: number, z: number): number {
    return this.def.elevation ?? this.ctx.heightAt(x, z);
  }

  private instanced(geo: THREE.BufferGeometry, mat: THREE.Material, count: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
    m.frustumCulled = false;
    this.ctx.scene.add(m);
    return m;
  }

  private action(t: number): ArmyAction {
    const { beat } = this.ctx.tl.at(t);
    let a = this.actionCache.get(beat.index);
    if (!a) {
      a = ArmyAction.parse(beat.actions[this.id] ?? {});
      this.actionCache.set(beat.index, a);
    }
    return a;
  }

  private readonly spinM = new THREE.Matrix4();
  private readonly spinR = new THREE.Matrix4();
  private readonly spinB = new THREE.Matrix4();

  /** Deslocamento do soldado i no instante t (por soldado com `stopAt`; senão o do exército). */
  private offOf(i: number, t: number): number {
    const o = this.offs?.[i];
    if (!o) return this.offsetAt(t);
    const f = Math.max(0, t / STEP);
    const k = Math.min(o.length - 2, Math.floor(f));
    return o[k] + (o[k + 1] - o[k]) * (f - k);
  }

  /**
   * Arremessos (`fling`): a cada passo junta `rate × dt`; quando completa um, o vivo mais perto de `from`
   * (dentro do alcance) sai voando para longe dele, gira e cai de costas onde a parábola tocar o chão.
   */
  private planFlings(steps: number, rng: Rng): void {
    let acc = 0;
    for (let k = 0; k < steps; k++) {
      const t = k * STEP;
      const fl = this.action(t).fling;
      if (!fl) { acc = 0; continue; }
      acc = Math.min(1.5, acc + fl.rate * STEP);
      while (acc >= 1) {
        let best = -1, bd = fl.reach;
        this.soldiers.forEach((sd, i) => {
          if (sd.dieAt <= t || sd.fling) return;
          const d = Math.hypot(sd.x - fl.from[0], sd.z0 + this.offOf(i, t) - fl.from[1]);
          if (d < bd) { bd = d; best = i; }
        });
        if (best < 0) break;
        acc -= 1;
        const sd = this.soldiers[best];
        const z = sd.z0 + this.offOf(best, t);
        const ang = Math.atan2(sd.x - fl.from[0], z - fl.from[1]) + rng.range(-0.7, 0.7);
        const h = rng.range(6, 10) * fl.power, vy = rng.range(6, 9.5) * fl.power;
        const T = (2 * vy) / G;
        sd.fling = { t, x: sd.x, z, vx: Math.sin(ang) * h, vy, vz: Math.cos(ang) * h, T, spin: rng.range(5, 9) * (rng.next() < 0.5 ? -1 : 1) };
        sd.dieAt = t + T;
        sd.landX = sd.x + sd.fling.vx * T;
        sd.landZ = z + sd.fling.vz * T;
        // Quem está perto leva um susto.
        this.soldiers.forEach((o, j) => {
          if (j !== best && Math.hypot(o.x - sd.x, o.z0 + this.offOf(j, t) - z) < 6) this.startles[j]?.push(t + 0.2 + hash1(j + t) * 0.3);
        });
      }
    }
  }

  private offsetAt(t: number): number {
    const f = Math.max(0, t / STEP);
    const i = Math.min(this.offset.length - 2, Math.floor(f));
    return this.offset[i] + (this.offset[i + 1] - this.offset[i]) * (f - i);
  }

  update(f: Frame): void {
    const { t } = f;
    const a = this.action(t);
    const off = this.offsetAt(t);
    const marching = Math.abs(a.speed) > 0.01;
    const torchesOn = a.torches ?? f.night > 0.35;
    const flick = 0.85 + 0.15 * Math.sin(t * 23) * Math.sin(t * 7.3);
    const gait = this.cavalry ? 9 : 7;
    let alive = 0;
    const N = this.soldiers.length;

    for (let i = 0; i < N; i++) {
      const s = this.soldiers[i];
      const dead = t >= s.dieAt;
      if (!dead && !(s.fling && t >= s.fling.t)) alive++;
      const fall = dead ? Math.min(1, (t - s.dieAt) * 3.5) : 0;
      const myOff = this.offs ? this.offOf(i, t) : off;
      const z = dead && s.landZ !== undefined ? s.landZ : s.z0 + (dead ? this.offOf(i, s.dieAt) : myOff);
      const y = this.groundY(s.x, z);
      const ph = t * gait + s.phase;
      const walking = this.offs ? Math.abs(this.offOf(i, t + 0.05) - myOff) > 0.02 : marching;
      const moving = walking && !dead;
      const bob = moving ? Math.abs(Math.sin(ph)) * (this.cavalry ? 0.3 : 0.14) : Math.sin(t * 1.3 + s.phase) * 0.015;
      // Vira de costas quando anda no sentido oposto ao que está olhando.
      const facingSign = Math.cos(this.def.yaw) >= 0 ? 1 : -1;
      const turned = !dead && Math.abs(a.speed) > 0.01 && Math.sign(a.speed) !== facingSign ? Math.PI : 0;
      const pitch = this.cavalry && moving ? Math.sin(ph * 2) * 0.07 : 0;
      // Cavalaria cai de lado; infantaria cai de costas.
      if (this.cavalry) this.e.set(pitch, s.yaw + turned + this.def.yaw, fall * Math.PI * 0.5);
      else this.e.set(-fall * Math.PI * 0.5, s.yaw + turned + this.def.yaw, moving ? Math.sin(ph) * 0.06 : 0);
      this.q.setFromEuler(this.e);
      this.v.set(s.x, y + bob, z);
      // Ainda do outro lado do portal: invisível.
      const hidden = a.hidden || (this.def.emergeAt !== undefined && z < this.def.emergeAt);
      const sc = hidden ? 0 : 1;
      const tr = s.traits;
      if (this.rigged) {
        const args: RigArgs = { z, y, yaw: s.yaw + turned + this.def.yaw, hidden, dead, marching: walking, off: myOff, torch: torchesOn && this.torchSet.has(i) };
        if (dead && s.landX !== undefined) args.x = s.landX;
        const fl = s.fling;
        if (fl && t >= fl.t && !dead) {
          // No ar: parábola girando, encolhido de susto.
          const u = t - fl.t;
          args.x = fl.x + fl.vx * u;
          args.z = fl.z + fl.vz * u;
          args.y = this.groundY(fl.x, fl.z) + fl.vy * u - 0.5 * G * u * u;
          args.marching = false;
          args.spin = fl.spin * u;
          args.yaw = Math.atan2(-fl.vx, -fl.vz);
        }
        if (a.ride && !dead) {
          // Embarcado: senta no assento i, olhando para a proa (remador), e acompanha o bote.
          const seat = seatOf(f, a.ride, i);
          if (seat) Object.assign(args, { x: seat.x, z: seat.z, y: seat.y - 0.55, yaw: seat.heading, marching: false });
          else args.hidden = true;
        }
        this.args[i] = args;
        this.updateRigged(f, i, s, args);
      } else {
        this.m4.compose(this.v, this.q, this.s.set(sc * tr.build, sc * tr.height, sc * tr.build));
        this.rootM[i].copy(this.m4);
        this.parts.forEach((p, k) => p.setMatrixAt(i, this.partMask[k][i] ? this.m4 : this.zero));
      }

      if (this.pools) {
        const grow = dead && !a.hidden ? Math.min(1, (t - s.dieAt) * 0.6) : 0;
        if (this.rigged) {
          // Poça sob o tronco caído (cada morte cai para um lado).
          this.v.setFromMatrixPosition(this.torsoM[i]);
          this.v.y = this.groundY(this.v.x, this.v.z) + 0.04;
        } else this.v.set(s.x, y + 0.04, z - (this.cavalry ? 0 : 1.1));
        this.m4.compose(this.v, this.q.identity(), this.s.set(grow * (this.cavalry ? 1.5 : 1), 1, grow * (this.cavalry ? 1.5 : 1)));
        this.pools.setMatrixAt(i, this.m4);
      }
    }
    // Estandartes acompanham seu portador.
    this.bannerIdx.forEach((si, j) => this.banners!.setMatrixAt(j, this.rootM[si]));
    // Tochas.
    const torchY = this.cavalry ? 3.0 : 1.9;
    this.torchIdx.forEach((si, j) => {
      const s = this.soldiers[si];
      this.v.setFromMatrixPosition(this.rootM[si]);
      const lit = torchesOn && !a.hidden && t < s.dieAt && !(this.def.emergeAt !== undefined && this.v.z < this.def.emergeAt);
      const sc = lit ? 1 : 0;
      // Articulado: a tocha fica na mão esquerda (o cabo passa pela mão). Rígido: ao lado do corpo.
      if (this.rigged) {
        this.a.setFromMatrixPosition(this.handLM[si]);
        this.v.set(this.a.x, this.a.y + 0.1, this.a.z);
      } else this.v.set(this.v.x - 0.55, this.v.y + torchY, this.v.z + 0.15);
      this.m4.compose(this.v, this.q.identity(), this.out.set(sc, sc, sc));
      this.torchStick.setMatrixAt(j, this.m4);
      const fl = lit ? 0.8 + 0.4 * hash1(Math.floor(t * 12) + j) : 0;
      this.m4.compose(this.s.set(this.v.x, this.v.y + 0.75, this.v.z), this.q.identity(), this.out.set(fl, fl * 1.3, fl));
      this.torchFlame.setMatrixAt(j, this.m4);
    });

    if (this.arrows) this.updateArrows(f);

    for (const m of [...this.parts, this.torchStick, this.torchFlame, this.banners, this.pools, this.arrows]) if (m) m.instanceMatrix.needsUpdate = true;

    const front = this.anchor('front', f);
    this.light.position.set(front.x, front.y + 5, front.z - 4);
    this.light.intensity = torchesOn ? 14 * flick * Math.max(0.3, f.night) : 0;
    this.alive = alive;
  }

  /**
   * Soldado articulado: escolhe a pose (do beat, marcha, morte), resolve o esqueleto
   * e escreve a matriz de cada parte (raiz × osso).
   */
  private updateRigged(f: Frame, i: number, s: Soldier, args: RigArgs, aim?: { yaw: number; pitch: number }): void {
    const { y, yaw, hidden, dead, marching, off, torch } = args;
    let { z } = args;
    let x = args.x ?? s.x;
    const rideX = x;
    const t = f.t;
    const tr = s.traits;
    if (hidden) {
      this.rootM[i].makeTranslation(x, y, z);
      for (const p of this.parts) p.setMatrixAt(i, this.zero);
      return;
    }
    const bp = this.beatPose[f.at.beat.index];
    const a = this.action(t);
    const stagger = (a.stagger ?? 1.2) * hash1(i * 1.7 + 3);
    let mix: PoseMix;
    let tau: number;
    let side = hash1(i * 9.1) > 0.5 ? 1 : -1;
    let recoil = 0;
    if (dead) {
      // Morte variada (de costas, de joelhos, de lado), saindo da pose em que estava.
      tau = t - s.dieAt;
      const was = this.beatPose[this.ctx.tl.at(s.dieAt).beat.index];
      const name = s.shot?.death ?? (s.fling ? 'deathBack' : DEATHS[Math.floor(hash1(i * 4.3 + 1) * 3) % 3]);
      mix = { from: was.pose, to: name, k: Math.min(1, tau / (s.shot ? 0.1 : 0.2)), tauFrom: s.dieAt - was.start };
      if (s.shot) {
        side = s.shot.side;
        // Tranco na direção da bala: o corpo é empurrado para longe do atirador e então cai.
        const jerk = 0.3 * (1 - Math.exp(-tau * 11));
        x += s.shot.dx * jerk;
        z += s.shot.dz * jerk;
      }
    } else {
      tau = Math.max(0, t - bp.start - stagger);
      const k = Math.min(1, (t - bp.start) / 0.6);
      mix = { from: bp.prev, to: bp.pose, k: bp.prev === bp.pose ? 1 : k, tauFrom: Math.max(0, t - bp.prevStart - stagger) };
      if (s.fling && t >= s.fling.t) {
        // No ar: encolhido de susto.
        tau = t - s.fling.t;
        mix = { from: bp.pose, to: 'startled', k: Math.min(1, tau / 0.1), tauFrom: tau };
      }
      // Susto (alguém caiu perto, ou levou um tiro de raspão): encolhe, vira e ergue a arma; depois volta.
      const st = s.fling && t >= s.fling.t ? undefined : this.startles[i];
      // Quem está atacando de sabre não para para se assustar.
      if (st?.length && bp.pose !== 'sabre') {
        let s0 = -Infinity;
        for (const v of st) if (v <= t) s0 = v;
        const age = t - s0;
        if (age < 2.4) {
          mix = mix.k >= 1 ? { from: mix.to, to: 'startled', k: Math.min(1, age / 0.12, (2.4 - age) / 0.6), tauFrom: tau } : { ...mix, to: 'startled', k: Math.min(1, age / 0.12, (2.4 - age) / 0.6) };
          tau = age;
        }
      }
      // Arcabuzeiro: ergue e mira antes do tiro, coice, e a recarga lenta antes de poder atirar de novo.
      const evs = this.fire.get(i);
      if (evs) {
        const sh = this.shooterMix(evs, t, bp.pose);
        if (sh) {
          mix = sh.mix;
          tau = sh.tau;
          recoil = sh.recoil;
        }
      }
    }
    const dist = Math.abs(dead ? this.offOf(i, s.dieAt) : off);
    const sv = solveMix(
      mix,
      { t, ph: s.phase, dist, moving: marching && !dead, tau, w: ARQUEBUS, H: tr.head, side, recoil, aimYaw: aim?.yaw, aimPitch: aim?.pitch },
      this.solved,
      torch && !dead
        ? (p) => {
            // Portador de tocha: mão esquerda segura a tocha à frente; o arcabuz fica só na direita.
            if (p.handL.on === 'weapon') p.handL = { on: 'torso', p: [-0.5, 0.42, 0.32], pole: [-1, -0.6, -0.3] };
          }
        : undefined,
    );
    if (sv.lie > 0.01 && this.def.elevation === undefined) {
      const tl = terrainTilt(this.ctx.heightAt, x, z, yaw);
      this.tilt[0] = tl[0]; this.tilt[1] = tl[1];
    } else { this.tilt[0] = 0; this.tilt[1] = 0; }
    this.v.set(x, x === rideX && z === args.z ? y : this.groundY(x, z), z);
    if (args.spin !== undefined) this.v.y = y;
    personMatrix(this.rootM[i], this.v, yaw, this.tilt, sv.lie, this.s.set(tr.build, tr.height, tr.build));
    if (args.spin) {
      // Cambalhota no ar: gira em torno do quadril.
      this.spinM.makeTranslation(0, 1, 0).multiply(this.spinR.makeRotationX(-args.spin)).multiply(this.spinB.makeTranslation(0, -1, 0));
      this.rootM[i].multiply(this.spinM);
    }
    const W = this.rootM[i];
    this.headM[i].multiplyMatrices(W, sv.bones[B.head]);
    this.weaponM[i].multiplyMatrices(W, sv.bones[B.weapon]);
    this.torsoM[i].multiplyMatrices(W, sv.bones[B.torso]);
    this.handLM[i].multiplyMatrices(W, sv.bones[B.handL]);
    for (let k = 0; k < this.parts.length; k++) {
      if (!this.partMask[k][i]) { this.parts[k].setMatrixAt(i, this.zero); continue; }
      this.m4.multiplyMatrices(W, sv.bones[this.partBone[k]]);
      this.parts[k].setMatrixAt(i, this.m4);
    }
  }

  /**
   * Pose de um arcabuzeiro pelos disparos dele: ergue e mira (ARQ_RAISE s antes), tiro com coice forte,
   * baixa a arma e faz a recarga lenta (vareta) — só depois pode mirar de novo. Fora disso: null (pose do beat).
   */
  private shooterMix(evs: ShotEvent[], t: number, beatPose: string): { mix: PoseMix; tau: number; recoil: number } | null {
    const last = lastShotBefore(evs, t);
    const next = evs.find((e) => e.t > t);
    if (last) {
      const age = t - last.t;
      if (age < ARQ_RECOVER) return { mix: { from: 'aim', to: 'aim', k: 1, tauFrom: age }, tau: age, recoil: age < 0.4 ? (1 - age / 0.4) ** 2 : 0 };
      const rt = age - ARQ_RECOVER;
      if (rt < ARQ_RELOAD) return { mix: { from: 'aim', to: 'reload', k: Math.min(1, rt / 0.35), tauFrom: age }, tau: rt, recoil: 0 };
      if (next && next.t - t < ARQ_RAISE + 0.6) return { mix: { from: 'reload', to: 'aim', k: Math.min(1, (rt - ARQ_RELOAD) / 0.6), tauFrom: rt }, tau: 0, recoil: 0 };
      if (rt < ARQ_RELOAD + 0.6) return { mix: { from: 'reload', to: beatPose, k: (rt - ARQ_RELOAD) / 0.6, tauFrom: rt }, tau: rt, recoil: 0 };
    }
    if (next && next.t - t < ARQ_RAISE) {
      const k = Math.min(1, Math.max(0, (ARQ_RAISE - (next.t - t)) / (ARQ_RAISE - 0.3)));
      return { mix: { from: beatPose, to: 'aim', k, tauFrom: 0 }, tau: 0, recoil: 0 };
    }
    return null;
  }

  private readonly aimP = new THREE.Vector3();
  private readonly inv = new THREE.Matrix4();
  private readonly wm = new THREE.Matrix4();
  private readonly mz = new THREE.Vector3();
  private readonly dz = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  /**
   * Depois que todas as entidades se posicionaram: arcabuzeiros apontam a arma para a âncora viva do alvo;
   * clarão e fumaça no disparo; névoa de sangue onde a bala acerta; poeira quando o corpo bate no chão.
   */
  lateUpdate(f: Frame): void {
    const t = f.t;
    this.blood.begin();
    this.dust.begin();
    this.smoke.begin();
    this.flash.begin();
    this.flashLight.intensity = 0;
    const visible = !this.action(t).hidden;
    if (this.rigged && visible)
      for (const [i, evs] of this.fire) {
        const s = this.soldiers[i], args = this.args[i];
        if (!s || !args || args.hidden || args.dead) continue;
        // Mira (só enquanto ergue / segura a pontaria).
        const last = lastShotBefore(evs, t);
        const next = evs.find((e) => e.t > t);
        const ev = last && t - last.t < ARQ_RECOVER ? last : next && next.t - t < ARQ_RAISE + 0.6 ? next : null;
        if (ev) {
          const P = this.aimP.copy(f.resolve(ev.aim));
          let yaw = 0, pitch = 0;
          for (let it = 0; it < 3; it++) {
            this.updateRigged(f, i, s, args, { yaw, pitch });
            if (it === 2) break;
            this.inv.copy(this.rootM[i]).invert();
            this.wm.multiplyMatrices(this.inv, this.weaponM[i]);
            this.mz.copy(this.muzzleLocal).applyMatrix4(this.wm);
            this.dz.setFromMatrixColumn(this.wm, 2).normalize();
            const v = P.clone().applyMatrix4(this.inv).sub(this.mz);
            yaw += wrap(Math.atan2(v.x, v.z) - Math.atan2(this.dz.x, this.dz.z));
            pitch += Math.atan2(v.y, Math.hypot(v.x, v.z)) - Math.atan2(this.dz.y, Math.hypot(this.dz.x, this.dz.z));
            yaw = Math.max(-1.1, Math.min(1.1, yaw));
            pitch = Math.max(-0.8, Math.min(0.8, pitch));
          }
        }
        // Clarão grande na boca do cano (2 quadros) + fumaça branca que fica pairando.
        for (const e of evs) {
          const age = t - e.t;
          if (age < 0 || age > this.smoke.life) continue;
          if (age < 1 / 15) {
            this.mz.copy(this.muzzleLocal).applyMatrix4(this.weaponM[i]);
            this.dz.set(0, 0, 1).transformDirection(this.weaponM[i]);
            this.flash.emit(t, e.t, this.mz, this.dz, e.seed, 1.4);
            this.flashLight.position.copy(this.mz);
            this.flashLight.intensity = 18 + 20 * f.night;
            f.shake += 0.05;
          }
          const dx = e.to[0] - e.from[0], dz = e.to[2] - e.from[2], L = Math.hypot(dx, dz) || 1;
          this.dz.set(dx / L, 0.15, dz / L);
          this.mz.setFromMatrixPosition(this.rootM[i]).addScaledVector(this.dz, 1.15);
          this.mz.y += 1.45 * s.traits.height;
          this.smoke.emit(t, e.t, this.mz, this.dz, e.seed);
        }
      }
    if (this.rigged) for (const m of this.parts) m.instanceMatrix.needsUpdate = true;

    if (visible) {
      // Sangue discreto onde a bala acerta (na direção da bala).
      for (const h of this.hitsOn) {
        if (t < h.hitAt || t > h.hitAt + this.blood.life) continue;
        const s = this.soldiers[h.victim];
        if (!s) continue;
        const z = s.z0 + this.offsetAt(h.hitAt);
        this.mz.set(s.x, this.groundY(s.x, z) + (typeof h.aim === 'string' && h.aim.endsWith('.head') ? 1.6 : 1.2) * s.traits.height, z);
        this.dz.set(h.to[0] - h.from[0], (h.to[1] - h.from[1]) * 0.3, h.to[2] - h.from[2]).normalize();
        this.blood.emit(t, h.hitAt, this.mz, this.dz, h.seed);
      }
      // Poeira quando o corpo bate no chão.
      for (const d of this.shotDeaths) {
        const t0 = d.t + DEATH_CONTACT[d.death];
        if (t < t0 || t > t0 + this.dust.life) continue;
        if (this.rigged) this.mz.setFromMatrixPosition(this.torsoM[d.victim]);
        else this.mz.setFromMatrixPosition(this.rootM[d.victim]);
        this.mz.y = this.groundY(this.mz.x, this.mz.z) + 0.05;
        this.dust.emit(t, t0, this.mz, this.up, d.victim * 7 + 1);
      }
    }
    this.blood.end();
    this.dust.end();
    this.smoke.end();
    this.flash.end();
  }

  /** Ondas de flechas em arco: sobem, caem no alvo e ficam cravadas um tempo. */
  private updateArrows(f: Frame): void {
    const arrows = this.arrows!;
    let slot = 0;
    for (const w of this.volleys) {
      const age = f.t - w.t;
      if (age < 0 || age > FLIGHT + STUCK) continue;
      const va = this.action(w.t).volley!;
      const target = f.resolve(va.target);
      const tx = target.x, ty = target.y, tz = target.z;
      const off = this.offsetAt(w.t);
      for (let k = 0; k < va.arrows && slot < arrows.count; k++, slot++) {
        const seed = w.seed * 131 + k;
        const shooter = this.soldiers[Math.floor(hash1(seed) * Math.min(this.soldiers.length, this.def.cols * 3))];
        this.a.set(shooter.x, this.groundY(shooter.x, shooter.z0 + off) + 1.8, shooter.z0 + off);
        this.b.set(tx + (hash1(seed + 1) - 0.5) * va.spread * 2, ty - 1.2, tz + (hash1(seed + 2) - 0.5) * va.spread);
        this.b.y = this.groundY(this.b.x, this.b.z);
        const p = Math.min(1, (age - hash1(seed + 3) * 0.25) / FLIGHT);
        if (p < 0) { this.hide(arrows, slot); continue; }
        const h = this.a.distanceTo(this.b) * 0.3;
        this.v.lerpVectors(this.a, this.b, p);
        this.v.y += 4 * h * p * (1 - p);
        this.out.subVectors(this.b, this.a);
        this.out.y += 4 * h * (1 - 2 * p);
        this.q.setFromUnitVectors(Army.FWD, this.out.normalize());
        if (p >= 1) this.v.addScaledVector(this.out, -0.35); // crava um pouco no chão
        this.m4.compose(this.v, this.q, this.s.set(1, 1, 1));
        arrows.setMatrixAt(slot, this.m4);
      }
    }
    for (; slot < arrows.count; slot++) this.hide(arrows, slot);
  }

  private hide(m: THREE.InstancedMesh, i: number) {
    this.m4.makeScale(0, 0, 0);
    m.setMatrixAt(i, this.m4);
  }

  /**
   * Âncoras: "front" (linha do vivo mais adiantado), "center",
   * e para close-ups: "hero", "hero.head", "hero.weapon" (um soldado vivo da frente, perto do meio).
   */
  anchor(name: string, f: Frame): THREE.Vector3 {
    // Soldado específico: "u3", "u3.head", "u3.eyes" (POV), "u3.weapon".
    const u = /^u(\d+)(?:\.(head|eyes|weapon))?$/.exec(name);
    if (u) return this.pointOf(Math.min(this.soldiers.length - 1, Number(u[1])), u[2]);
    if (name.startsWith('hero')) {
      const mid = this.def.front[0];
      let best = -1, bestScore = Infinity;
      // A fileira que está de cara para o inimigo: a primeira, ou a última se o exército olha para -z.
      const candidates = this.byFront.slice(0, this.def.cols * 2);
      for (const i of candidates) {
        const sd = this.soldiers[i];
        if (sd.dieAt <= f.t) continue;
        const score = Math.abs(sd.x - mid);
        if (score < bestScore) { bestScore = score; best = i; }
      }
      if (best >= 0) {
        return this.pointOf(best, name.split('.')[1]);
      }
    }
    const first = this.byFront.find((i) => this.soldiers[i].dieAt > f.t);
    const z = (first !== undefined ? this.soldiers[first].z0 : this.def.front[2]) + this.offsetAt(f.t);
    const x = this.def.front[0];
    if (name === 'center') {
      const zc = z - (this.def.rows * this.spacing * 1.15) / 2;
      return this.out.set(x, this.groundY(x, zc) + 1.2, zc);
    }
    return this.out.set(x, this.groundY(x, z) + 1.2, z);
  }

  /** Ponto de um soldado no mundo: corpo, cabeça, olhos (um pouco à frente do rosto, para POV) ou arma. */
  private pointOf(i: number, part?: string): THREE.Vector3 {
    if (this.rigged) {
      if (part === 'head') return this.out.copy(this.headLocal).applyMatrix4(this.headM[i]);
      if (part === 'eyes') return this.out.copy(this.headLocal).add(new THREE.Vector3(0, 0.05, 0.35)).applyMatrix4(this.headM[i]);
      if (part === 'weapon') return this.out.copy(this.weaponLocal).applyMatrix4(this.weaponM[i]);
      return this.out.set(0, 1.2, 0).applyMatrix4(this.rootM[i]);
    }
    this.m4.copy(this.rootM[i]);
    const local =
      part === 'head' ? this.headLocal
      : part === 'eyes' ? this.headLocal.clone().add(new THREE.Vector3(0, 0.05, 0.35))
      : part === 'weapon' ? this.weaponLocal
      : new THREE.Vector3(0, 1.2, 0);
    return this.out.copy(local).applyMatrix4(this.m4);
  }

  vars(): Record<string, number> {
    return { alive: this.alive, total: this.soldiers.length, dead: this.soldiers.length - this.alive };
  }
}

/** Ângulo em (-π, π]. */
function wrap(a: number): number {
  a %= Math.PI * 2;
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}
