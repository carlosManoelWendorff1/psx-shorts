import { z } from 'zod';
import { Range, Target, Vec2 } from '../episodes/schema';
import { ShipAction } from './actions';
import { hash1 } from './rng';
import type { Timeline } from './timeline';

/**
 * Ordens do galeão, dos botes e do forte, e as agendas derivadas (puro, sem Three.js).
 * Como em `actions.ts`, o vídeo e o áudio (`audio/shipCues.ts`) usam as MESMAS agendas:
 * cada canhão troveja no quadro do clarão e a bala cai no quadro da cratera.
 */

export const GalleonAction = ShipAction.extend({
  /**
   * Bordada: os canhões de um costado disparam em sequência contra `target` (âncora ou ponto).
   * `side`: bombordo (port, esquerda olhando a proa), boreste (starboard) ou `auto` (o costado virado para o alvo).
   */
  broadside: z
    .object({
      target: Target,
      side: z.enum(['port', 'starboard', 'auto']).default('auto'),
      /** Segundos dentro do beat do primeiro disparo. */
      at: z.number().default(0.4),
      /** Quantos canhões disparam (até 10 por costado). */
      guns: z.number().int().min(1).max(10).default(10),
      /** Segundos entre um canhão e o próximo. */
      interval: z.number().default(0.18),
      /** Espalhamento das balas em volta do alvo (m). */
      spread: z.number().default(7),
    })
    .optional(),
  /** Fogo no navio, 0..1 (herda): chamas e fumaça se espalhando a partir do meio do casco até as velas. */
  fire: Range.optional(),
  /** Afundando, 0..1 (herda): aderna, embica e desce. */
  sink: Range.optional(),
  /** Explosão do paiol de pólvora: segundos dentro do beat. Depois dela o navio fica em chamas. */
  explode: z.number().optional(),
  /** Lanternas acesas (padrão: acesas à noite). */
  lanterns: z.boolean().optional(),
  /** Carga explosiva presa no costado de bombordo, piscando: aparece neste segundo do beat e fica até a explosão. */
  charge: z.number().optional(),
});
export type GalleonAction = z.infer<typeof GalleonAction>;

export const BoatAction = z.object({
  /** Destino [x, z] neste beat (sai de onde terminou o beat anterior). */
  to: Vec2.optional(),
  /** Remadores remando (bote a remo) / motor ligado (inflável). Padrão: sim, enquanto anda. */
  rowing: z.boolean().optional(),
  hidden: z.boolean().default(false),
});
export type BoatAction = z.infer<typeof BoatAction>;

/** Canhões por costado no modelo do galeão. */
export const GUNS_PER_SIDE = 10;

export interface CannonShot {
  /** Instante do disparo (clarão + estrondo). */
  t: number;
  /** Instante em que a bala cai. */
  land: number;
  /** Índice do canhão no costado (0 = mais perto da proa). */
  gun: number;
  side: 'port' | 'starboard' | 'auto';
  seed: number;
  beat: number;
}

/** Tempo de voo da bala (s): curto, mas o bastante para ver o arco. */
export const cannonFlight = (seed: number) => 1.15 + hash1(seed * 3.7) * 0.55;

/** Disparos de canhão de um galeão (para o vídeo e para o áudio). */
export function broadsideShots(tl: Timeline, id: string): CannonShot[] {
  const out: CannonShot[] = [];
  for (const b of tl.beats) {
    if (!b.actions[id]) continue;
    const a = GalleonAction.parse(b.actions[id]);
    if (!a.broadside) continue;
    const bs = a.broadside;
    for (let i = 0; i < bs.guns; i++) {
      const seed = b.index * 100 + i;
      // Ordem de tiro da proa para a popa, com um pouco de irregularidade (cada equipe tem seu tempo).
      const t = b.start + bs.at + i * bs.interval + (hash1(seed) - 0.5) * bs.interval * 0.6;
      if (t >= b.end) break;
      const gun = Math.round(((i + 0.5) / bs.guns) * GUNS_PER_SIDE - 0.5);
      out.push({ t, land: t + cannonFlight(seed), gun, side: bs.side, seed, beat: b.index });
    }
  }
  return out;
}

/** Instante da explosão do paiol (a primeira ordem `explode` do roteiro), ou null. */
export function explodeTime(tl: Timeline, id: string): number | null {
  for (const b of tl.beats) {
    const a = b.actions[id];
    if (a && typeof a.explode === 'number') return b.start + Math.min(b.duration, Math.max(0, a.explode));
  }
  return null;
}

/** Fogo efetivo no instante t: o do roteiro, ou o que a explosão acendeu (sobe sozinho depois dela). */
export function fireLevel(tl: Timeline, id: string, t: number): number {
  const scripted = tl.actionCarry(id, 'fire', t, 0);
  const te = explodeTime(tl, id);
  const after = te !== null && t >= te ? Math.min(1, 0.45 + (t - te) * 0.08) : 0;
  return Math.max(0, Math.min(1, Math.max(scripted, after)));
}

/** Navio afundando no instante t, 0..1. */
export function sinkLevel(tl: Timeline, id: string, t: number): number {
  return Math.max(0, Math.min(1, tl.actionCarry(id, 'sink', t, 0)));
}

/** Trechos [de, até] com o navio pegando fogo (para o som de fogo contínuo), com o nível médio. */
export function fireSpans(tl: Timeline, id: string, step = 0.25): { from: number; to: number; level: number }[] {
  const out: { from: number; to: number; level: number }[] = [];
  let cur: { from: number; to: number; sum: number; n: number } | null = null;
  for (let t = 0; t <= tl.duration; t += step) {
    const f = fireLevel(tl, id, t) * (1 - sinkLevel(tl, id, t));
    if (f > 0.05) {
      if (!cur) cur = { from: t, to: t, sum: 0, n: 0 };
      cur.to = t + step;
      cur.sum += f;
      cur.n++;
    } else if (cur) {
      out.push({ from: cur.from, to: cur.to, level: cur.sum / cur.n });
      cur = null;
    }
  }
  if (cur) out.push({ from: cur.from, to: Math.min(tl.duration, cur.to), level: cur.sum / cur.n });
  return out;
}

/** Bote: posição [x, z] no fim de cada beat (o destino `to` herda; sem `to`, fica onde está). */
export function boatPath(tl: Timeline, id: string, start: [number, number]): { from: [number, number]; to: [number, number] }[] {
  let p = start;
  return tl.beats.map((b) => {
    const a = BoatAction.parse(b.actions[id] ?? {});
    const from = p;
    const to = a.to ?? p;
    p = to;
    return { from, to };
  });
}
