import type { EpisodeInput } from './schema';

/** Todo arquivo em src/episodes/*.ts com `export default defineEpisode(...)` entra aqui sozinho. */
const modules = import.meta.glob<{ default: EpisodeInput }>(['./*.ts', '!./index.ts', '!./schema.ts'], { eager: true });

export const episodes: Record<string, EpisodeInput> = Object.fromEntries(
  Object.values(modules).map((m) => [m.default.id, m.default]),
);
