import type { ArmyDef, EntityDef, SquadDef, Target } from '../episodes/schema';
import { ArmyAction, armyOffsets, isCombatOrder, offsetAt, SquadAction, squadPlan, type SquadBeatPlan } from './actions';
import { hash1, hashString } from './rng';
import { easings, sampleRange, type Timeline } from './timeline';

/**
 * Agenda de COMBATE: a fonte única de verdade dos tiros mirados e das mortes que eles causam.
 * Puro (sem Three.js) e determinístico: o vídeo (Squad/Army) e o áudio (cues.ts) leem os MESMOS eventos,
 * então cada disparo tem exatamente um som, um clarão, um coice e uma bala; cada morte, uma queda.
 *
 * Ordens (num beat, no atirador):
 *   { firing: true, target: 'guardas.u0.head' }      → mira nesse soldado até ele cair (1 tiro, às vezes 2–3)
 *   { engage: 'patrulha', kills?: 6, cadence?: 1.2 } → derruba um a um, o mais perto primeiro
 *   { firing: true, target: 'selva.m1', shots: 1 }   → tiro num ponto/âncora qualquer (sem morte)
 * Exército de portugueses atirando = arcabuz: um tiro, fumaça, e a recarga lenta antes do próximo.
 */

export type V3 = [number, number, number];
export type WeaponKind = 'rifle' | 'arquebus';
export type DeathName = 'deathBack' | 'deathKnees' | 'deathSide';

export interface ShotEvent {
  /** Instante do disparo (clarão, coice, som). */
  t: number;
  /** Quando a bala chega (impacto / início da morte). */
  hitAt: number;
  shooter: string;
  /** Índice do membro (esquadrão) ou do soldado (exército) que atira. */
  member: number;
  weapon: WeaponKind;
  silent: boolean;
  /** Exército atingido, e qual soldado (−1 = tiro num ponto/âncora). */
  army: string | null;
  victim: number;
  /** Para onde a arma aponta (âncora viva, ex.: "guardas.u0.head"). */
  aim: Target;
  /** A bala acerta o corpo? (`false` = passa raspando e levanta poeira.) */
  hit: boolean;
  /** Este tiro mata. */
  kill: boolean;
  /** Posições aproximadas (sem terreno) do atirador e do ponto de chegada — direção do tiro e da queda. */
  from: V3;
  to: V3;
  seed: number;
  beat: number;
}

export interface DeathEvent {
  /** = hitAt do tiro que matou. */
  t: number;
  victim: number;
  shooter: string;
  member: number;
  from: V3;
  to: V3;
  /** Morte escolhida pela direção do tiro (cai para longe do atirador) + semente. */
  death: DeathName;
  /** Lado da queda (±1), para `deathSide`. */
  side: 1 | -1;
  seed: number;
}

export interface CombatAgenda {
  shots: ShotEvent[];
  /** Disparos de uma entidade, em ordem de tempo. */
  byShooter: Map<string, ShotEvent[]>;
  /** Mortes por tiro de cada exército, em ordem de tempo. */
  deaths: Map<string, DeathEvent[]>;
  /** Todos os tiros que acertam soldados de um exército (inclusive os que só ferem). */
  hits: Map<string, ShotEvent[]>;
}

/** Velocidade VISUAL da bala (m/s): rápida, mas o risco aparece em 2–4 quadros. */
export const BULLET_SPEED: Record<WeaponKind, number> = { rifle: 140, arquebus: 110 };
/** Cadência padrão por atirador (s). */
export const CADENCE: Record<WeaponKind, number> = { rifle: 1.1, arquebus: 60 };
/** Arcabuz: coice e baixa a arma (s) antes de começar a recarga. */
export const ARQ_RECOVER = 0.5;
/** Duração da recarga do arcabuz (clipe `reload` em anim/poses.ts). */
export const ARQ_RELOAD = 6.4;
/** Tempo para erguer e mirar de novo depois de recarregar. */
export const ARQ_RAISE = 1.2;
/** Intervalo mínimo entre dois tiros do mesmo arcabuz: nunca atira sem ter recarregado. */
export const ARQ_MIN_GAP = ARQ_RECOVER + ARQ_RELOAD + ARQ_RAISE;
/** Quanto tempo depois do início da morte o corpo toca o chão (som da queda). */
export const DEATH_CONTACT: Record<DeathName, number> = { deathBack: 0.8, deathKnees: 1.3, deathSide: 0.85 };

const cache = new WeakMap<Timeline, CombatAgenda>();

/** Agenda de combate do episódio (com cache por timeline). */
export function combatAgenda(entities: EntityDef[], tl: Timeline): CombatAgenda {
  let a = cache.get(tl);
  if (!a) cache.set(tl, (a = buildCombat(entities, tl)));
  return a;
}

/** Quantos tiros este soldado aguenta: quase sempre 1; às vezes 2 ou 3 (semente estável). */
export function shotsToKill(army: string, victim: number): number {
  const h = hash1((hashString(army) % 9973) + victim * 13.37);
  return h < 0.75 ? 1 : h < 0.92 ? 2 : 3;
}

/**
 * Morte pela direção do tiro, no referencial da vítima (cai para LONGE do atirador):
 * tiro de frente → de costas; por trás → de joelhos e de cara no chão; de lado → de lado.
 */
export function chooseDeath(from: V3, to: V3, facingRad: number, seed: number): { death: DeathName; side: 1 | -1 } {
  let dx = to[0] - from[0], dz = to[2] - from[2];
  const len = Math.hypot(dx, dz) || 1;
  dx /= len; dz /= len;
  const fwd = dx * Math.sin(facingRad) + dz * Math.cos(facingRad);
  const right = dx * Math.cos(facingRad) - dz * Math.sin(facingRad);
  // `deathSide` com side = +1 cai para −x local: a bala indo para −x.
  const side: 1 | -1 = right < 0 ? 1 : -1;
  const h = hash1(seed * 1.7 + 0.3);
  if (fwd < -0.45) return { death: h < 0.25 ? 'deathKnees' : 'deathBack', side };
  if (fwd > 0.45) return { death: 'deathKnees', side };
  return { death: h < 0.2 ? 'deathKnees' : 'deathSide', side };
}

// ---------- posições aproximadas (puras) ----------

interface ArmyInfo {
  def: ArmyDef;
  n: number;
  offsets: Float32Array;
}

function armyInfo(def: ArmyDef, tl: Timeline): ArmyInfo {
  return { def, n: def.spots ? def.spots.length : def.cols * def.rows, offsets: armyOffsets(tl, def.id) };
}

/** Posição aproximada (sem o desvio aleatório da formação) do soldado i no instante t. y = altura do alvo. */
export function armySoldierAt(info: ArmyInfo, i: number, t: number, y = 1.2): V3 {
  const d = info.def;
  if (d.spots) {
    const sp = d.spots[i];
    return [sp[0], y, sp[1]];
  }
  const cav = d.unit === 'cavalry';
  const spacing = d.spacing ?? (cav ? 2.4 : 1.4);
  const r = Math.floor(i / d.cols), c = i % d.cols;
  return [d.front[0] + (c - (d.cols - 1) / 2) * spacing, y, d.front[2] - r * spacing * (cav ? 1.4 : 1.15) + offsetAt(info.offsets, t)];
}

/** Para onde o soldado olha (rad, 0 = +z). */
function armyFacing(info: ArmyInfo, i: number, tl: Timeline, t: number): number {
  const d = info.def;
  if (d.spots) return (((d.spots[i][2] ?? 0) as number) * Math.PI) / 180;
  const sp = ArmyAction.parse(tl.action(d.id, t)).speed;
  const facingSign = Math.cos(d.yaw) >= 0 ? 1 : -1;
  return d.yaw + (Math.abs(sp) > 0.01 && Math.sign(sp) !== facingSign ? Math.PI : 0);
}

function armyVisible(info: ArmyInfo, tl: Timeline, t: number, i: number): boolean {
  if (ArmyAction.parse(tl.action(info.def.id, t)).hidden) return false;
  if (info.def.emergeAt !== undefined && armySoldierAt(info, i, t)[2] < info.def.emergeAt) return false;
  return true;
}

interface SquadInfo {
  def: SquadDef;
  plan: SquadBeatPlan[];
  /** Deslocamento acumulado no início de cada beat. */
  starts: [number, number][];
}

function squadInfo(def: SquadDef, tl: Timeline): SquadInfo {
  const plan = squadPlan(tl, def.id, def.members.length, def.defaultHidden);
  const starts: [number, number][] = [];
  let x = 0, z = 0;
  for (const p of plan) {
    starts.push([x, z]);
    x += p.move[0];
    z += p.move[1];
  }
  return { def, plan, starts };
}

/** Posição aproximada do membro i (mesma conta de deslocamento do `Squad`, sem o terreno). */
export function squadMemberAt(info: SquadInfo, tl: Timeline, i: number, t: number): V3 {
  const { beat, k } = tl.at(t);
  const p = info.plan[beat.index];
  const e = easings.inOut(k);
  const a = SquadAction.parse(beat.actions[info.def.id] ?? {});
  const adv = sampleRange(a.advance, k);
  const rel = info.def.members[Math.min(i, info.def.members.length - 1)];
  const low = /prone|crawl/i.test(p.poses[i] ?? '');
  const st = info.starts[beat.index];
  return [
    info.def.pos[0] + rel[0] + st[0] + p.move[0] * e + Math.sin(info.def.facing) * adv,
    info.def.pos[1] + rel[1] + (low ? 0.3 : 1.35),
    info.def.pos[2] + rel[2] + st[1] + p.move[1] * e + Math.cos(info.def.facing) * adv,
  ];
}

// ---------- montagem da agenda ----------

interface Stream {
  shooter: string;
  member: number;
  next: number;
  gap: number;
  weapon: WeaponKind;
  silent: boolean;
  budget: { shots: number; kills: number };
  /** Alvo fixo (soldado), ou engajamento, ou ponto. */
  mode: 'fixed' | 'engage' | 'point';
  army: string | null;
  fixedVictim: number;
  part: string;
  point?: Target;
  claimed: number;
  count: number;
  done: boolean;
}

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function buildCombat(entities: EntityDef[], tl: Timeline): CombatAgenda {
  const armies = new Map<string, ArmyInfo>();
  const squads = new Map<string, SquadInfo>();
  for (const e of entities) {
    if (e.kind === 'army') armies.set(e.id, armyInfo(e, tl));
    if (e.kind === 'squad') squads.set(e.id, squadInfo(e, tl));
  }
  /** Quando cada soldado levou o tiro fatal (instante do DISPARO; a queda é em hitAt). */
  const killedAt = new Map<string, Map<number, number>>();
  const shotsOn = new Map<string, number>();
  const lastShot = new Map<string, number>();
  const shots: ShotEvent[] = [];
  const deaths = new Map<string, DeathEvent[]>();
  const isDead = (army: string, i: number, t: number) => {
    const k = killedAt.get(army)?.get(i);
    return k !== undefined && k <= t;
  };

  /** Posição aproximada de qualquer alvo do roteiro (ponto, soldado, membro de esquadrão, entidade). */
  const pointOf = (target: Target, t: number): V3 | null => {
    if (Array.isArray(target)) return [target[0], target[1], target[2]];
    const [id, sub = '', part = ''] = target.split('.');
    const ar = armies.get(id);
    if (ar) {
      const u = /^u(\d+)$/.exec(sub);
      const i = u ? Math.min(ar.n - 1, Number(u[1])) : 0;
      return armySoldierAt(ar, i, t, part === 'head' || part === 'eyes' ? 1.6 : 1.2);
    }
    const sq = squads.get(id);
    if (sq) {
      const m = /^m(\d+)$/.exec(sub);
      return squadMemberAt(sq, tl, m ? Number(m[1]) : 0, t);
    }
    return null;
  };

  for (const b of tl.beats) {
    const streams: Stream[] = [];
    for (const e of entities) {
      if (e.kind !== 'squad' && e.kind !== 'army') continue;
      const raw = b.actions[e.id];
      if (!raw) continue;
      const a = e.kind === 'squad' ? SquadAction.parse(raw) : ArmyAction.parse(raw);
      // Esquadrão: só com ordem de tiro mirado (senão é a rajada antiga). Exército: todo tiro é mirado.
      if (e.kind === 'squad' ? !isCombatOrder(a) : !(a.firing || a.engage)) continue;
      if (e.kind === 'squad' && squads.get(e.id)!.plan[b.index].hidden) continue;
      if (e.kind === 'army' && a.hidden) continue;
      const weapon: WeaponKind = e.kind === 'army' && (e.unit === 'conquistador' || e.unit === 'pirate') ? 'arquebus' : 'rifle';
      const silent = e.kind === 'squad' && (a as SquadAction).silent;
      const n = e.kind === 'squad' ? e.members.length : armies.get(e.id)!.n;
      const shooters = (a.shooters ?? (e.kind === 'squad' || n <= 12 ? [...Array(n).keys()] : [...Array((e as ArmyDef).cols).keys()])).filter((m) => m < n);
      const cadence = a.cadence ?? CADENCE[weapon];
      const gap = weapon === 'arquebus' ? Math.max(cadence, ARQ_MIN_GAP) : cadence;
      // Alvo: engajamento, soldado fixo ("x.uN[.head]") ou ponto/âncora.
      let mode: Stream['mode'] = 'point';
      let army: string | null = null;
      let fixedVictim = -1;
      let part = '';
      if (a.engage && armies.has(a.engage)) {
        mode = 'engage';
        army = a.engage;
      } else if (typeof a.target === 'string') {
        const m = /^([^.]+)\.u(\d+)(?:\.(head|eyes|weapon))?$/.exec(a.target);
        if (m && armies.has(m[1])) {
          mode = 'fixed';
          army = m[1];
          fixedVictim = Math.min(armies.get(army)!.n - 1, Number(m[2]));
          part = m[3] === 'head' || m[3] === 'eyes' ? '.head' : '';
        }
      }
      if (mode === 'point' && a.target === undefined) continue;
      const budget = { shots: a.shots ?? Infinity, kills: mode === 'fixed' ? 1 : (a.kills ?? Infinity) };
      const delay = a.delay ?? 0.6;
      shooters.forEach((m, j) => {
        const key = `${e.id}#${m}`;
        const stagger = (j * Math.min(gap, 2.4)) / shooters.length + hash1(b.index * 31 + m * 7.1) * 0.15;
        const prev = lastShot.get(key);
        const next = Math.max(b.start + delay + stagger, prev !== undefined ? prev + gap : -Infinity);
        streams.push({ shooter: e.id, member: m, next, gap, weapon, silent, budget, mode, army, fixedVictim, part, point: mode === 'point' ? a.target : undefined, claimed: -1, count: 0, done: false });
      });
    }

    const end = b.end - 0.1;
    for (;;) {
      let s: Stream | undefined;
      for (const c of streams) if (!c.done && c.next < end && (!s || c.next < s.next)) s = c;
      if (!s) break;
      const t = s.next;
      const key = `${s.shooter}#${s.member}`;
      if (s.budget.shots <= 0 || s.budget.kills <= 0) { s.done = true; continue; }
      // Atirador português que já caiu não atira.
      if (armies.has(s.shooter) && isDead(s.shooter, s.member, t)) { s.done = true; continue; }
      let victim = -1;
      if (s.mode === 'fixed') {
        if (isDead(s.army!, s.fixedVictim, t)) { s.done = true; continue; }
        victim = s.fixedVictim;
      } else if (s.mode === 'engage') {
        const ar = armies.get(s.army!)!;
        if (s.claimed >= 0 && !isDead(s.army!, s.claimed, t)) victim = s.claimed;
        else {
          // O vivo mais perto que nenhum outro atirador já escolheu.
          const taken = new Set(streams.filter((o) => o !== s && o.army === s!.army && o.claimed >= 0 && !isDead(o.army!, o.claimed, t)).map((o) => o.claimed));
          const from = shooterPos(s, t);
          let best = Infinity;
          for (let i = 0; i < ar.n; i++) {
            if (isDead(s.army!, i, t) || taken.has(i) || !armyVisible(ar, tl, t, i)) continue;
            const d = dist(from, armySoldierAt(ar, i, t));
            if (d < best) { best = d; victim = i; }
          }
          s.claimed = victim;
        }
        if (victim < 0) { s.done = true; continue; }
      }
      if (s.army && !armyVisible(armies.get(s.army)!, tl, t, victim)) { s.next = t + 0.25; continue; }

      const seed = (hashString(key) % 10007) * 131 + b.index * 977 + s.count;
      const from = shooterPos(s, t);
      let to: V3;
      let hit = false, kill = false;
      let aim: Target;
      if (s.army) {
        const ar = armies.get(s.army)!;
        const target = armySoldierAt(ar, victim, t, s.part ? 1.6 : 1.2);
        const vk = `${s.army}#${victim}`;
        const n = (shotsOn.get(vk) ?? 0) + 1;
        shotsOn.set(vk, n);
        kill = n >= shotsToKill(s.army, victim);
        // Os tiros antes do fatal: metade raspa (o alvo se assusta), metade passa perto e levanta poeira.
        hit = kill || hash1(seed + 0.5) < 0.5;
        aim = `${s.army}.u${victim}${s.part}`;
        if (hit) to = target;
        else {
          const dx = target[0] - from[0], dz = target[2] - from[2];
          const L = Math.hypot(dx, dz) || 1;
          const off = (hash1(seed + 1.5) < 0.5 ? -1 : 1) * (0.5 + hash1(seed + 2.5) * 0.5);
          to = [target[0] + (-dz / L) * off + (dx / L) * 1.2, 0, target[2] + (dx / L) * off + (dz / L) * 1.2];
        }
      } else {
        aim = s.point!;
        to = pointOf(s.point!, t) ?? [from[0], 0, from[2] + 10];
      }
      const hitAt = t + Math.max(0.05, dist(from, to) / BULLET_SPEED[s.weapon]);
      const ev: ShotEvent = { t, hitAt, shooter: s.shooter, member: s.member, weapon: s.weapon, silent: s.silent, army: s.army, victim, aim, hit, kill, from, to, seed, beat: b.index };
      shots.push(ev);
      s.count++;
      s.budget.shots--;
      lastShot.set(key, t);
      if (kill) {
        s.budget.kills--;
        let m = killedAt.get(s.army!);
        if (!m) killedAt.set(s.army!, (m = new Map()));
        m.set(victim, t);
        const ar = armies.get(s.army!)!;
        const dd = chooseDeath(from, to, armyFacing(ar, victim, tl, t), seed);
        let list = deaths.get(s.army!);
        if (!list) deaths.set(s.army!, (list = []));
        list.push({ t: hitAt, victim, shooter: s.shooter, member: s.member, from, to, death: dd.death, side: dd.side, seed });
      }
      // Fuzil: cadência com leve irregularidade; depois de derrubar, um respiro para achar o próximo.
      s.next = t + (s.weapon === 'rifle' ? s.gap * (0.85 + hash1(seed + 3.5) * 0.3) + (kill ? 0.25 : 0) : s.gap);
    }
  }

  function shooterPos(s: Stream, t: number): V3 {
    const sq = squads.get(s.shooter);
    if (sq) return squadMemberAt(sq, tl, s.member, t);
    return armySoldierAt(armies.get(s.shooter)!, s.member, t, 1.45);
  }

  shots.sort((a, b) => a.t - b.t);
  const byShooter = new Map<string, ShotEvent[]>();
  const hits = new Map<string, ShotEvent[]>();
  for (const s of shots) {
    if (!byShooter.has(s.shooter)) byShooter.set(s.shooter, []);
    byShooter.get(s.shooter)!.push(s);
    if (s.army && s.hit) {
      if (!hits.has(s.army)) hits.set(s.army, []);
      hits.get(s.army)!.push(s);
    }
  }
  for (const l of deaths.values()) l.sort((a, b) => a.t - b.t);
  return { shots, byShooter, deaths, hits };
}

// ---------- consultas para a animação ----------

/** Para onde um atirador mira no instante t: alvo `a` → `b` com mistura `k` (troca suave de alvo depois de cada abate). */
export interface AimState {
  a: ShotEvent;
  b: ShotEvent;
  k: number;
}

/**
 * Mira de um atirador (eventos dele, do beat atual, em ordem). Antes do 1º tiro já aponta para o 1º alvo;
 * entre dois tiros em alvos diferentes, troca depois que a bala chegou e antes do próximo disparo.
 */
export function aimAt(evs: ShotEvent[], t: number): AimState | null {
  if (!evs.length) return null;
  const i = evs.findIndex((e) => e.t > t);
  if (i < 0) return { a: evs[evs.length - 1], b: evs[evs.length - 1], k: 1 };
  if (i === 0) return { a: evs[0], b: evs[0], k: 1 };
  const prev = evs[i - 1], next = evs[i];
  if (sameAim(prev.aim, next.aim)) return { a: next, b: next, k: 1 };
  const s1 = next.t - 0.1;
  const s0 = Math.min(s1 - 0.05, Math.max(prev.hitAt + 0.2, next.t - 0.6));
  const k = Math.min(1, Math.max(0, (t - s0) / (s1 - s0)));
  return { a: prev, b: next, k: k * k * (3 - 2 * k) };
}

const sameAim = (a: Target, b: Target) => (Array.isArray(a) && Array.isArray(b) ? a.every((v, i) => v === b[i]) : a === b);

/** Último disparo até t (para coice e clarão), ou null. */
export function lastShotBefore(evs: ShotEvent[], t: number): ShotEvent | null {
  let best: ShotEvent | null = null;
  for (const e of evs) {
    if (e.t > t) break;
    best = e;
  }
  return best;
}

/** Coice 0..1 de um disparo (pico no tiro, some em 0,25 s). */
export function recoilOf(age: number): number {
  if (age < 0 || age > 0.25) return 0;
  const k = 1 - age / 0.25;
  return k * k;
}
