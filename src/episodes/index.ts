import type { EpisodeInput } from './schema';

/**
 * Todos os episódios: historias/<id>/episodio.ts (vídeos do canal) e laboratorio/<id>/episodio.ts (testes do motor).
 * Basta criar a pasta (npm run novo -- <id>); entra aqui sozinho.
 */
const modules = import.meta.glob<{ default: EpisodeInput }>(['../../historias/*/episodio.ts', '../../laboratorio/*/episodio.ts'], { eager: true });

export const episodes: Record<string, EpisodeInput> = Object.fromEntries(
  Object.values(modules).map((m) => [m.default.id, m.default]),
);
