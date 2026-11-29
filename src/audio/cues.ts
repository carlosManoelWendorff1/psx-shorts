import type { Episode, SoundName } from '../episodes/schema';
import {
  ArmyAction,
  deathTimes,
  FLIGHT,
  impactTimes,
  shotTimes,
  squadPlan,
  type SquadBeatPlan,
  VehicleAction,
  volleyTimes,
} from '../engine/actions';
import { ARQ_RECOVER, combatAgenda, DEATH_CONTACT } from '../engine/combat';
import { hash1 } from '../engine/rng';
import { easings, type Timeline } from '../engine/timeline';

/** Sons pontuais: os do roteiro (`SoundName`) + tiros + foley automático. */
export type CueSound =
  | SoundName
  | 'shot'
  | 'cannon'
  | 'suppressed'
  | 'step'
  | 'runStep'
  | 'heavyStep'
  | 'crawl'
  | 'brush'
  | 'shovel'
  | 'leaves'
  | 'trap'
  | 'bodyfall'
  | 'armor'
  | 'jingle'
  | 'arquebus'
  | 'ramrod';

export interface Cue {
  t: number;
  sound: CueSound;
  gain: number;
  seed: number;
  /** −1 (esquerda) .. 1 (direita). */
  pan?: number;
}

/** Som contínuo entre dois instantes (ex.: fogueira acesa). */
export interface Loop {
  from: number;
  to: number;
  sound: 'fire';
  gain: number;
  seed: number;
  pan?: number;
}

const planCache = new WeakMap<Timeline, Map<string, SquadBeatPlan[]>>();
/** `squadPlan` com cache por timeline (é consultado muitas vezes). */
export function planOf(tl: Timeline, id: string, members: number, defaultHidden: boolean): SquadBeatPlan[] {
  let m = planCache.get(tl);
  if (!m) planCache.set(tl, (m = new Map()));
  let p = m.get(id);
  if (!p) m.set(id, (p = squadPlan(tl, id, members, defaultHidden)));
  return p;
}

/** Mesma fase por membro que o `Squad` usa nos ciclos de animação (passos caem no quadro do pé no chão). */
const memberPhase = (i: number) => hash1(i * 7.7) * 10;
/** Velocidades angulares dos ciclos de `rig.applyPose`. */
const CYCLE = { walk: 7, run: 11, crawl: 4, dig: 4.5 } as const;
/** Transição entre poses no `Squad` (s). */
const BLEND = 0.6;

/**
 * Instantes em [a, b) em que (t + phase)·w = offset + k·step (padrão: step = π, os zeros de
 * sin((t + phase)·w) — cada pé que toca o chão no ciclo de andar).
 */
function cycleTimes(a: number, b: number, w: number, phase: number, offset = 0, step = Math.PI): number[] {
  const out: number[] = [];
  const k = Math.ceil(((a + phase) * w - offset) / step);
  for (let t = (k * step + offset) / w - phase; t < b; t += step / w) if (t >= a) out.push(t);
  return out;
}

/** Velocidade relativa (0..1) do deslocamento suavizado (inOut) no ponto k do beat. */
function easeSpeed(k: number): number {
  const d = 1e-3;
  return Math.min(1, (easings.inOut(Math.min(1, k + d)) - easings.inOut(Math.max(0, k - d))) / (2 * d) / 2);
}

/** Momentos em que um valor que herda (`actionCarry`) ultrapassa `level` subindo. */
function crossings(tl: Timeline, id: string, key: string, f: (v: number) => number, level: number): number[] {
  const out: number[] = [];
  let prev = f(tl.actionCarry(id, key, 0, 0));
  for (let t = 0.02; t < tl.duration; t += 0.02) {
    const v = f(tl.actionCarry(id, key, t, 0));
    if (prev <= level && v > level) out.push(t);
    prev = v;
  }
  return out;
}

/** Intervalos em que `test(t)` vale (amostrado a cada 0,1 s). */
function intervals(tl: Timeline, test: (t: number) => boolean): [number, number][] {
  const out: [number, number][] = [];
  let open: number | null = null;
  for (let t = 0; t <= tl.duration; t += 0.1) {
    const on = test(t);
    if (on && open === null) open = t;
    if (!on && open !== null) {
      out.push([open, t]);
      open = null;
    }
  }
  if (open !== null) out.push([open, tl.duration]);
  return out;
}

/** O episódio se passa na selva? (folhas no chão e mato roçando) */
function isJungle(ep: Episode): boolean {
  return (ep.audio.ambience ?? (ep.world.trees?.style === 'jungle' ? 'jungle' : 'x')) === 'jungle';
}

/**
 * Lista todos os sons do episódio a partir do roteiro: os `sfx` escritos à mão
 * + os automáticos (tiros, flechas, explosões, foley), usando as mesmas agendas do vídeo.
 */
export function buildCues(ep: Episode, tl: Timeline): Cue[] {
  const cues: Cue[] = [];
  for (const b of tl.beats) b.sfx.forEach((s, i) => cues.push({ t: b.start + s.at, sound: s.sound, gain: s.gain, seed: b.index * 100 + i }));
  const jungle = isJungle(ep);

  for (const e of ep.entities) {
    if (e.kind === 'squad') {
      for (const s of shotTimes(tl, e.id)) {
        // Supressor: "pft" + mecanismo, baixo mas audível.
        const silent = (tl.action(e.id, s.t) as { silent?: boolean }).silent === true;
        if (silent) cues.push({ t: s.t, sound: 'suppressed', gain: 0.4 + hash1(s.seed) * 0.12, seed: s.seed % 12, pan: (hash1(s.seed + 3) - 0.5) * 0.4 });
        else cues.push({ t: s.t, sound: 'shot', gain: 0.35 + hash1(s.seed) * 0.4, seed: s.seed % 16 });
      }
      cues.push(...squadFoley(e.id, e.members.map((m) => m[0]), e.defaultHidden, tl, jungle));
    }
    if (e.kind === 'vehicle' && e.model === 'apc')
      for (const s of shotTimes(tl, e.id, VehicleAction)) cues.push({ t: s.t, sound: 'cannon', gain: 0.8, seed: s.seed % 6 });
    if (e.kind === 'army') {
      for (const v of volleyTimes(tl, e.id)) {
        cues.push({ t: v.t, sound: 'whoosh', gain: 0.9, seed: v.seed % 4 });
        cues.push({ t: v.t + FLIGHT - 0.1, sound: 'impact', gain: 0.8, seed: v.seed % 4 });
      }
      // Corpos caindo (o boneco toca o chão ~0,29 s depois de morrer: fall = (t − dieAt)·3,5).
      const cap = e.spots ? e.spots.length : e.cols * e.rows;
      let last = -1;
      for (const [j, t] of deathTimes(tl, e.id, cap).entries()) {
        if (ArmyAction.parse(tl.action(e.id, t)).hidden) continue;
        if (t - last < 0.12) continue; // muitas mortes juntas: um baque por vez (não vira ruído)
        last = t;
        const pan = (hash1(j * 3.1 + 1) - 0.5) * 0.8;
        cues.push({ t: t + 0.27, sound: 'bodyfall', gain: 0.7, seed: j % 10, pan });
        if (e.unit === 'conquistador') cues.push({ t: t + 0.3, sound: 'armor', gain: 0.3, seed: j % 8, pan });
      }
      // Pequenos grupos de conquistadores marchando: passos de bota e o tilintar da armadura.
      if (e.unit === 'conquistador') {
        const n = e.spots ? e.spots.length : e.cols * e.rows;
        if (n <= 40)
          for (let t = 0, j = 0; t < tl.duration; t += 0.18, j++) {
            const a = ArmyAction.parse(tl.action(e.id, t));
            if (a.hidden || Math.abs(a.speed) < 0.3) continue;
            const rate = Math.min(7, n * 2 * Math.min(1, Math.abs(a.speed) / 2)); // passos/s do grupo
            if (hash1(j * 1.7 + n) > rate * 0.18) continue;
            const tt = t + hash1(j) * 0.18;
            const pan = (hash1(j * 5.3) - 0.5) * 0.9;
            cues.push({ t: tt, sound: 'heavyStep', gain: 0.16, seed: j % 12, pan });
            if (hash1(j * 2.9) < 0.55) cues.push({ t: tt + 0.02, sound: 'jingle', gain: 0.07, seed: j % 8, pan });
          }
      }
    }
    if (e.kind === 'impacts') for (const ev of impactTimes(tl, e.id)) cues.push({ t: ev.t, sound: 'explosion', gain: 0.9, seed: ev.seed % 6 });
    if (e.kind === 'traps') {
      const n = e.spots.length;
      // Cada armadilha cede quando sprung·n − 0,8·i passa de 0 (mesma regra do `Traps`).
      for (let i = 0; i < n; i++)
        for (const t of crossings(tl, e.id, 'sprung', (v) => v * n - i * 0.8, 0.02))
          cues.push({ t, sound: 'trap', gain: i === 0 ? 0.75 : 0.45, seed: i, pan: (i - (n - 1) / 2) * 0.25 });
      // Cobertura de galhos e folhas sendo montada.
      for (let i = 0; i < n; i++)
        for (const t of crossings(tl, e.id, 'covered', (v) => v * n - i, 0.05))
          for (let k = 0; k < 3; k++) cues.push({ t: t + k * 0.55, sound: 'leaves', gain: 0.28, seed: i * 3 + k, pan: (hash1(i + k) - 0.5) * 0.5 });
      // Buraco sendo cavado sem ninguém na pose `dig`: pazadas genéricas enquanto `dug` cresce.
      for (const [a, b] of intervals(tl, (t) => {
        const d0 = tl.actionCarry(e.id, 'dug', t, 0), d1 = tl.actionCarry(e.id, 'dug', t + 0.1, 0);
        return d1 > d0 + 1e-4 && !digPoseAt(ep, tl, t);
      }))
        for (let t = a, k = 0; t < b; t += 1.4, k++) cues.push({ t, sound: 'shovel', gain: 0.3, seed: k % 8 });
    }
  }
  cues.push(...combatCues(ep, tl));
  return cues.sort((a, b) => a.t - b.t);
}

/**
 * Tiro mirado: exatamente UM som por disparo da agenda de combate (supressor, fuzil ou arcabuz, com as
 * socadas da vareta na recarga) e a queda de cada corpo quando ele toca o chão (mesma morte do vídeo).
 */
function combatCues(ep: Episode, tl: Timeline): Cue[] {
  const out: Cue[] = [];
  const ag = combatAgenda(ep.entities, tl);
  for (const s of ag.shots) {
    const def = ep.entities.find((e) => e.id === s.shooter);
    let pan = 0;
    if (def?.kind === 'squad') {
      const spread = Math.max(1, ...def.members.map((m) => Math.abs(m[0])));
      pan = (def.members[s.member][0] / spread) * 0.45;
    }
    if (s.weapon === 'arquebus') {
      out.push({ t: s.t, sound: 'arquebus', gain: 0.95, seed: s.seed % 6, pan });
      // Recarga (clipe `reload`): três socadas da vareta.
      for (const [k, at] of [3.35, 3.85, 4.35].entries()) out.push({ t: s.t + ARQ_RECOVER + at, sound: 'ramrod', gain: 0.1, seed: (s.seed + k) % 6, pan });
    } else if (s.silent) out.push({ t: s.t, sound: 'suppressed', gain: 0.45 + hash1(s.seed) * 0.1, seed: s.seed % 12, pan });
    else out.push({ t: s.t, sound: 'shot', gain: 0.55 + hash1(s.seed) * 0.2, seed: s.seed % 16, pan });
  }
  for (const [army, deaths] of ag.deaths) {
    const def = ep.entities.find((e) => e.id === army);
    deaths.forEach((d, j) => {
      if (ArmyAction.parse(tl.action(army, d.t)).hidden) return;
      const pan = (hash1(d.victim * 3.1 + 1) - 0.5) * 0.6;
      if (d.death === 'deathKnees') out.push({ t: d.t + 0.45, sound: 'bodyfall', gain: 0.35, seed: (j + 5) % 10, pan });
      const t = d.t + DEATH_CONTACT[d.death];
      out.push({ t, sound: 'bodyfall', gain: 0.75, seed: j % 10, pan });
      if (def?.kind === 'army' && def.unit === 'conquistador') out.push({ t: t + 0.03, sound: 'armor', gain: 0.3, seed: j % 8, pan });
    });
  }
  return out;
}

/** Alguém de algum esquadrão está na pose `dig` no instante t? */
function digPoseAt(ep: Episode, tl: Timeline, t: number): boolean {
  const beat = tl.at(t).beat.index;
  for (const e of ep.entities) {
    if (e.kind !== 'squad') continue;
    const p = planOf(tl, e.id, e.members.length, e.defaultHidden)[beat];
    if (!p.hidden && p.poses.includes('dig')) return true;
  }
  return false;
}

/** Foley de um esquadrão: passos, corrida, rastejar, mato roçando e pazadas, em sincronia com os ciclos do rig. */
function squadFoley(id: string, xs: number[], defaultHidden: boolean, tl: Timeline, jungle: boolean): Cue[] {
  const out: Cue[] = [];
  const plan = planOf(tl, id, xs.length, defaultHidden);
  const spread = Math.max(1, ...xs.map(Math.abs));
  for (const p of plan) {
    if (p.hidden) continue;
    const b = tl.beats[p.beat];
    p.poses.forEach((pose, i) => {
      const ph = memberPhase(i);
      const pan = (xs[i] / spread) * 0.45;
      const seedBase = p.beat * 97 + i * 13;
      if (pose === 'dig') {
        // Lâmina entra na terra no pico do movimento dos braços: sin(ph·4,5) = 1.
        cycleTimes(b.start + BLEND, b.end, CYCLE.dig, ph, Math.PI / 2, 2 * Math.PI).forEach((t, k) => out.push({ t, sound: 'shovel', gain: 0.34, seed: (seedBase + k) % 8, pan }));
        return;
      }
      if (!p.moving) return;
      const at = (t: number) => (t - b.start) / b.duration;
      if (/crawl|prone/i.test(pose)) {
        // Rastejar: um arrasto por meio ciclo dos braços.
        cycleTimes(b.start, b.end, CYCLE.crawl, ph).forEach((t, k) =>
          out.push({ t, sound: 'crawl', gain: 0.2 * (0.5 + 0.5 * easeSpeed(at(t))), seed: (seedBase + k) % 10, pan }),
        );
        return;
      }
      const run = pose === 'run';
      const steps = cycleTimes(b.start, b.end, run ? CYCLE.run : CYCLE.walk, ph);
      steps.forEach((t, k) => {
        const v = easeSpeed(at(t));
        if (v < 0.08) return; // parado de fato: sem passo
        out.push({ t, sound: run ? 'runStep' : 'step', gain: (run ? 0.3 : 0.22) * (0.45 + 0.55 * v), seed: (seedBase + k) % 16, pan });
        // Mato roçando no corpo (selva fechada): de vez em quando, mais na corrida.
        if (jungle && hash1(seedBase * 3 + k) < (run ? 0.35 : 0.2)) out.push({ t: t + 0.05, sound: 'brush', gain: 0.13 * v, seed: (seedBase + k) % 8, pan });
      });
    });
  }
  return out;
}

/** Sons contínuos: fogueiras acesas (`campfire.lit`, e as do acampamento à noite). */
export function buildLoops(ep: Episode, tl: Timeline): Loop[] {
  const out: Loop[] = [];
  ep.entities.forEach((e, ei) => {
    if (e.kind === 'campfire')
      for (const [a, b] of intervals(tl, (t) => tl.actionCarry(e.id, 'lit', t, 0) > 0.5)) out.push({ from: a, to: b, sound: 'fire', gain: 0.32, seed: ei });
    if (e.kind === 'camp' && e.fires.length)
      for (const [a, b] of intervals(tl, (t) => tl.actionCarry(e.id, 'built', t, 0) > 0.5 && tl.env('night', t, 0) > 0.35))
        out.push({ from: a, to: b, sound: 'fire', gain: 0.1, seed: ei + 50, pan: 0.2 });
  });
  return out;
}

/** Nível do "tropel" (exércitos marchando/galopando) no instante t, 0..1. */
export function marchLevel(ep: Episode, tl: Timeline, t: number): number {
  let level = 0;
  for (const e of ep.entities) {
    if (e.kind !== 'army') continue;
    const a = ArmyAction.parse(tl.action(e.id, t));
    if (a.hidden) continue;
    const n = e.spots ? e.spots.length : e.cols * e.rows;
    // Grupos pequenos têm passos individuais (heavyStep); o tropel é para massa de gente/cavalos.
    const mass = Math.min(1, n / 60);
    level += (Math.abs(a.speed) / 5) * (e.unit === 'cavalry' ? 1.4 : 0.7) * mass;
  }
  return Math.min(1, level);
}
