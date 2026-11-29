import type { Look, Person } from '../episodes/schema';
import type { Rng } from './rng';

export interface Traits {
  height: number;
  build: number;
  head: number;
  skin: string;
  hair: string;
  beard: boolean;
  mustache: boolean;
  facePaint: boolean;
  helmet: boolean;
  patch: boolean;
  earring: boolean;
}

/** Sorteia os traços de uma pessoa dentro do `look`; o que vier em `fixed` manda. */
export function rollTraits(look: Look, rng: Rng, fixed: Person = {}): Traits {
  const pick = <T>(a: T[]) => a[rng.int(a.length)];
  const t: Traits = {
    height: rng.range(look.height[0], look.height[1]),
    build: rng.range(look.build[0], look.build[1]),
    head: look.head,
    skin: pick(look.skin),
    hair: pick(look.hair),
    beard: rng.next() < look.beard,
    mustache: rng.next() < look.mustache,
    facePaint: rng.next() < look.facePaint,
    helmet: rng.next() < look.helmet,
    // Sorteados por último: não mudam os traços de episódios antigos.
    patch: rng.next() < look.patch,
    earring: rng.next() < look.earring,
  };
  // Sorteia tudo antes (mantém a sequência estável) e só então aplica o que é fixo.
  return { ...t, ...Object.fromEntries(Object.entries(fixed).filter(([k, v]) => v !== undefined && k !== 'name')) } as Traits;
}
