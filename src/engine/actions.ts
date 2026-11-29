import { z } from 'zod';
import { Range, Target } from '../episodes/schema';
import { hash1 } from './rng';
import type { Timeline } from './timeline';

/**
 * Ordens que cada tipo de entidade aceita em `beat.actions[id]`, e as agendas derivadas delas.
 * Este arquivo é puro (sem Three.js): o vídeo e o gerador de áudio usam as MESMAS agendas,
 * então o som de cada tiro/flecha/explosão cai exatamente no quadro certo.
 */

export const ArmyAction = z.object({
  /** m/s. Positivo avança (+z), negativo recua. */
  speed: z.number().default(0),
  /** Soldados que caem por segundo. */
  killsPerSec: z.number().default(0),
  /** Exatamente N soldados caem durante este beat (na segunda metade). */
  kill: z.number().int().optional(),
  /** Força tochas acesas/apagadas. Padrão: acesas à noite. */
  torches: z.boolean().optional(),
  /** Esconde o exército inteiro neste beat (ex.: ainda não desembarcou). */
  hidden: z.boolean().default(false),
  /**
   * Pose dos soldados articulados (portugueses): idle, lookAround, patrol, march, aim, reload, startled,
   * crouch, crouchAim, signal... Sem isso: `march`/`run` quando anda, `idle` parado. Mortes são automáticas.
   */
  pose: z.string().optional(),
  /** Segundos de desencontro entre soldados ao começar a pose (ex.: recargas não sincronizadas). Padrão 1.2. */
  stagger: z.number().optional(),
  /** Chuva de flechas (arqueiros). */
  volley: z
    .object({
      target: Target,
      /** Segundos entre ondas. */
      period: z.number().default(2.2),
      arrows: z.number().int().default(70),
      spread: z.number().default(9),
    })
    .optional(),
});
export type ArmyAction = z.infer<typeof ArmyAction>;

export const SquadAction = z.object({
  firing: z.boolean().default(false),
  /** Para onde atirar. Ex.: "army.front". */
  target: Target.optional(),
  /** Espalhamento dos tiros, em metros. */
  spread: z.number().default(18),
  /** Tiros por segundo (soma do grupo) — usado no áudio. */
  rate: z.number().default(11),
  /** Ataque silencioso: sem traçantes nem clarão (armas com supressor). */
  silent: z.boolean().default(false),
  /** Esconde/mostra o grupo (padrão: `defaultHidden` da entidade). */
  hidden: z.boolean().optional(),
  /** Metros andados para a frente durante o beat (ex.: [0, 8] = avança 8 m). */
  advance: Range.default(0),
  /**
   * Pose de todos: idle, lookAround, walk, patrol, run, crouch, aim, crouchAim, prone, proneAim, crawl,
   * binoculars, proneBinoculars, dig, sit, signal, signalStop, signalAdvance, signalDown,
   * reload, startled, deathBack, deathKnees, deathSide (lista em engine/anim/poses.ts).
   * Sem isso, mantém a do beat anterior. Clipes (recarga, susto, mortes) começam quando a pose começa.
   */
  pose: z.string().optional(),
  /** Pose por membro (na ordem de `members`); sobrepõe `pose`. */
  poses: z.array(z.string()).optional(),
  /** Deslocamento do grupo [dx, dz] em metros durante o beat. Acumula entre beats. */
  move: z.tuple([z.number(), z.number()]).optional(),
  /** Para onde olham (graus; 0 = +z, 90 = +x). Sem isso: direção do movimento, ou a anterior. */
  face: z.number().optional(),
  faces: z.array(z.number()).optional(),
});

export const CircleAction = z.object({
  /** Brilho 0..1 (0 = apagado). */
  glow: Range.default(0),
  /** Coluna de luz subindo do círculo, 0..1. */
  pillar: Range.default(0),
});

export const CrowdAction = z.object({
  /** Fogem deste ponto [x, z]. */
  flee: z.tuple([z.number(), z.number()]).optional(),
  /** Pessoas puxadas para `to` por segundo. */
  abduct: z.object({ to: z.tuple([z.number(), z.number(), z.number()]), rate: z.number().default(6), max: z.number().int().default(1e9) }).optional(),
});
export type SquadAction = z.infer<typeof SquadAction>;

export const VehicleAction = z.object({
  headlights: z.boolean().default(false),
  /** Metralhadora/canhão do veículo atirando. */
  firing: z.boolean().default(false),
  target: Target.optional(),
  /** Metros atrás da posição final (chegando): [30, 0] = entra em cena andando 30 m. */
  offset: Range.default(0),
});

export const PortalAction = z.object({
  /** 0 = fechado, 1 = aberto. */
  open: Range.default(1),
  /** Instabilidade: tremula e pisca (0..1). */
  unstable: Range.default(0),
});

export const ImpactsAction = z.object({
  target: Target,
  /** Explosões por segundo. */
  rate: z.number().default(1),
  spread: z.number().default(10),
});

export const TacticsAction = z.object({
  /** Nomes dos desenhos visíveis neste beat. */
  show: z.array(z.string()).default([]),
});

export function parseAction<S extends z.ZodTypeAny>(schema: S, tl: Timeline, id: string, beatIndex: number): z.infer<S> {
  return schema.parse(tl.beats[beatIndex].actions[id] ?? {});
}

// ---------- agendas ----------

export interface Event {
  t: number;
  /** Semente estável do evento (posição, variação...). */
  seed: number;
  beat: number;
}

/** Momentos das explosões de uma entidade `impacts`. */
export function impactTimes(tl: Timeline, id: string): Event[] {
  const out: Event[] = [];
  for (const b of tl.beats) {
    if (!b.actions[id]) continue;
    const a = ImpactsAction.parse(b.actions[id]);
    const n = Math.floor(b.duration * a.rate);
    for (let i = 0; i < n; i++) {
      const seed = b.index * 1000 + i;
      out.push({ t: b.start + (i + 0.2 + hash1(seed) * 0.6) / a.rate, seed, beat: b.index });
    }
  }
  return out;
}

/** Momentos de disparo das ondas de flechas de um exército. */
export function volleyTimes(tl: Timeline, id: string): Event[] {
  const out: Event[] = [];
  for (const b of tl.beats) {
    if (!b.actions[id]) continue;
    const a = ArmyAction.parse(b.actions[id]);
    if (!a.volley) continue;
    for (let t = b.start + 0.3, i = 0; t < b.end; t += a.volley.period, i++) out.push({ t, seed: b.index * 1000 + i, beat: b.index });
  }
  return out;
}

/** Disparos individuais (para o áudio) de um esquadrão ou veículo. */
export function shotTimes(tl: Timeline, id: string, schema: typeof SquadAction | typeof VehicleAction = SquadAction): Event[] {
  const out: Event[] = [];
  for (const b of tl.beats) {
    if (!b.actions[id]) continue;
    const a = schema.parse(b.actions[id]) as { firing: boolean; rate?: number };
    if (!a.firing) continue;
    const rate = a.rate ?? 3;
    let t = b.start + 0.05;
    let i = 0;
    while (t < b.end) {
      const seed = b.index * 10000 + i++;
      out.push({ t, seed, beat: b.index });
      t += (0.4 + hash1(seed) * 1.2) / rate; // rajadas irregulares
    }
  }
  return out;
}

export const FLIGHT = 1.7;

export const ShipAction = z.object({
  /** Metros atrás da posição final, ao longo da proa: [60, 0] = chegando; [0, -60] = indo embora. */
  offset: Range.default(0),
});

export const PalisadeAction = z.object({
  /** Quanto da paliçada está de pé, 0..1. */
  built: Range.default(0),
});

export const FaunaAction = z.object({
  /** Espécies visíveis neste beat. Padrão: todas, e a onça só à noite. */
  show: z.array(z.string()).optional(),
});
