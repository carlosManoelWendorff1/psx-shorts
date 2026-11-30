import { describe, expect, it } from 'vitest';
import piloto from '../../historias/arquivo-001-selva-vs-caravelas/episodio';
import { Beat, Episode } from '../episodes/schema';
import { CARD_MAX_WORDS, lintHud } from './hudLint';

const cam = { from: { pos: [0, 0, 0], look: [0, 0, -1] } };
const beat = (card: { title: string; text: string }, caption: string) => Beat.parse({ duration: 2, camera: cam, card, caption });

describe('lintHud', () => {
  it('aceita card curto e diferente da legenda', () => {
    expect(lintHud({ id: 'x', beats: [beat({ title: 'Estratégia', text: 'Bater e sumir' }, 'A regra é bater e sumir. Nunca do mesmo lugar.')] })).toEqual([]);
  });

  it(`avisa card com mais de ${CARD_MAX_WORDS} palavras`, () => {
    const w = lintHud({ id: 'x', beats: [beat({ title: 'T', text: 'um dois três quatro cinco seis sete' }, 'outra coisa')] });
    expect(w).toHaveLength(1);
    expect(w[0]).toMatch(/7 palavras/);
  });

  it('avisa card igual à legenda (ignorando acentos e pontuação)', () => {
    const w = lintHud({ id: 'x', beats: [beat({ title: 'T', text: 'Água fervida!' }, 'agua fervida')] });
    expect(w.some((m) => m.includes('repete a legenda'))).toBe(true);
  });

  it('o piloto passa sem avisos e tem gancho e marca', () => {
    const ep = Episode.parse(piloto);
    expect(lintHud(ep)).toEqual([]);
    expect(ep.hook?.title).toBe('5 vs 200');
    expect(ep.brand?.intro).toBe(true);
    expect(ep.brand?.endCard?.prompt).toBe('QUAL O PRÓXIMO CONFRONTO?');
  });

  it('gancho e marca são opcionais (episódios antigos continuam válidos)', () => {
    const ep = Episode.parse({ id: 'y', title: 'y', entities: [], beats: [{ duration: 1, camera: cam }] });
    expect(ep.hook).toBeUndefined();
    expect(ep.brand).toBeUndefined();
  });
});
