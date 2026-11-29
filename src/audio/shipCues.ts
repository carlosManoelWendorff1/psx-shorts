import type { Episode } from '../episodes/schema';
import { broadsideShots, explodeTime, fireSpans } from '../engine/navalActions';
import { hash1 } from '../engine/rng';
import type { Timeline } from '../engine/timeline';
import type { Cue, Loop } from './cues';

/**
 * Sons do galeão (separado de `cues.ts` para não mexer no foley do combate):
 * cada canhão troveja no quadro do clarão, a bala cai com uma pancada de terra/água no quadro da cratera,
 * o paiol explode e o navio em chamas crepita enquanto queima. Mesmas agendas do vídeo (`navalActions.ts`).
 */
export function shipCues(ep: Episode, tl: Timeline): Cue[] {
  const out: Cue[] = [];
  for (const e of ep.entities) {
    if (e.kind !== 'ship' || e.model !== 'galleon') continue;
    for (const s of broadsideShots(tl, e.id)) {
      const pan = ((s.gun - 4.5) / 4.5) * 0.5;
      out.push({ t: s.t, sound: 'cannonBoom', gain: 0.85 + hash1(s.seed) * 0.15, seed: s.seed % 6, pan });
      out.push({ t: s.land, sound: 'explosion', gain: 0.32, seed: (s.seed % 5) + 10, pan: -pan * 0.6 });
    }
    const te = explodeTime(tl, e.id);
    if (te !== null) {
      out.push({ t: te, sound: 'bigExplosion', gain: 1, seed: 1 });
      out.push({ t: te + 0.05, sound: 'boom', gain: 0.6, seed: 3 });
    }
  }
  return out;
}

/** Fogo contínuo enquanto o galeão queima (volume pelo tamanho do incêndio). */
export function shipLoops(ep: Episode, tl: Timeline): Loop[] {
  const out: Loop[] = [];
  ep.entities.forEach((e, i) => {
    if (e.kind !== 'ship' || e.model !== 'galleon') return;
    for (const sp of fireSpans(tl, e.id)) out.push({ from: sp.from, to: sp.to, sound: 'fire', gain: 0.18 + 0.32 * sp.level, seed: 90 + i, pan: 0.1 });
  });
  return out;
}
