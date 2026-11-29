import type { Episode, SoundName } from '../episodes/schema';
import { ArmyAction, FLIGHT, impactTimes, shotTimes, VehicleAction, volleyTimes } from '../engine/actions';
import { hash1 } from '../engine/rng';
import type { Timeline } from '../engine/timeline';

export type CueSound = SoundName | 'shot' | 'cannon';

export interface Cue {
  t: number;
  sound: CueSound;
  gain: number;
  seed: number;
}

/**
 * Lista todos os sons do episódio a partir do roteiro: os `sfx` escritos à mão
 * + os automáticos (tiros, flechas, explosões), usando as mesmas agendas do vídeo.
 */
export function buildCues(ep: Episode, tl: Timeline): Cue[] {
  const cues: Cue[] = [];
  for (const b of tl.beats) b.sfx.forEach((s, i) => cues.push({ t: b.start + s.at, sound: s.sound, gain: s.gain, seed: b.index * 100 + i }));

  for (const e of ep.entities) {
    if (e.kind === 'squad')
      for (const s of shotTimes(tl, e.id)) {
        const silent = (tl.action(e.id, s.t) as { silent?: boolean }).silent === true; // supressor: só um 'tuc' baixo
        cues.push({ t: s.t, sound: 'shot', gain: silent ? 0.08 : 0.35 + hash1(s.seed) * 0.4, seed: s.seed % 16 });
      }
    if (e.kind === 'vehicle' && e.model === 'apc')
      for (const s of shotTimes(tl, e.id, VehicleAction)) cues.push({ t: s.t, sound: 'cannon', gain: 0.8, seed: s.seed % 6 });
    if (e.kind === 'army')
      for (const v of volleyTimes(tl, e.id)) {
        cues.push({ t: v.t, sound: 'whoosh', gain: 0.9, seed: v.seed % 4 });
        cues.push({ t: v.t + FLIGHT - 0.1, sound: 'impact', gain: 0.8, seed: v.seed % 4 });
      }
    if (e.kind === 'impacts') for (const ev of impactTimes(tl, e.id)) cues.push({ t: ev.t, sound: 'explosion', gain: 0.9, seed: ev.seed % 6 });
  }
  return cues.sort((a, b) => a.t - b.t);
}

/** Nível do "tropel" (exércitos marchando/galopando) no instante t, 0..1. */
export function marchLevel(ep: Episode, tl: Timeline, t: number): number {
  let level = 0;
  for (const e of ep.entities) {
    if (e.kind !== 'army') continue;
    const a = ArmyAction.parse(tl.action(e.id, t));
    level += (Math.abs(a.speed) / 5) * (e.unit === 'cavalry' ? 1.4 : 0.7);
  }
  return Math.min(1, level);
}
