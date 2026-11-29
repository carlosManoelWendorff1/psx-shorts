import type { Beat, Ease, Range } from '../episodes/schema';

export const easings: Record<Ease, (k: number) => number> = {
  linear: (k) => k,
  in: (k) => k * k,
  out: (k) => 1 - (1 - k) * (1 - k),
  inOut: (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2),
};

export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export function sampleRange(r: Range, k: number): number {
  return typeof r === 'number' ? r : lerp(r[0], r[1], k);
}

export interface TimedBeat extends Beat {
  index: number;
  start: number;
  end: number;
}

export interface BeatAt {
  beat: TimedBeat;
  /** Progresso 0..1 dentro do beat. */
  k: number;
  /** Segundos desde o início do beat. */
  local: number;
}

/** Linha do tempo: converte a lista de beats em tempos absolutos e responde "o que vale no instante t". */
export class Timeline {
  readonly beats: TimedBeat[];
  readonly duration: number;

  constructor(beats: Beat[]) {
    let t = 0;
    this.beats = beats.map((b, index) => {
      const tb: TimedBeat = { ...b, index, start: t, end: t + b.duration };
      t += b.duration;
      return tb;
    });
    this.duration = t;
  }

  at(t: number): BeatAt {
    const tt = clamp(t, 0, this.duration - 1e-6);
    let lo = 0;
    let hi = this.beats.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.beats[mid].start <= tt) lo = mid;
      else hi = mid - 1;
    }
    const beat = this.beats[lo];
    const local = tt - beat.start;
    return { beat, local, k: local / beat.duration };
  }

  /** Valor de um stat no instante t; se o beat não define, herda o valor final do último que definiu. */
  stat(name: string, t: number): number | undefined {
    return this.carry(t, (b) => b.stats[name], (k) => k);
  }

  env(name: 'night' | 'fog' | 'music' | 'ash' | 'desat' | 'nv' | 'exposure' | 'moon', t: number, fallback: number): number {
    return this.carry(t, (b) => b.env[name], easings.inOut) ?? fallback;
  }

  /** Valor numérico de uma ordem que "herda": se o beat não define, vale o final do último beat que definiu. */
  actionCarry(entityId: string, key: string, t: number, fallback: number): number {
    const v = this.carry(t, (b) => b.actions[entityId]?.[key] as Range | undefined, (k) => k);
    return v ?? fallback;
  }

  action(entityId: string, t: number): Record<string, unknown> {
    return this.at(t).beat.actions[entityId] ?? {};
  }

  private carry(t: number, pick: (b: TimedBeat) => Range | undefined, ease: (k: number) => number): number | undefined {
    const { beat, k } = this.at(t);
    const own = pick(beat);
    if (own !== undefined) return sampleRange(own, ease(k));
    for (let i = beat.index - 1; i >= 0; i--) {
      const prev = pick(this.beats[i]);
      if (prev !== undefined) return sampleRange(prev, 1);
    }
    return undefined;
  }
}
