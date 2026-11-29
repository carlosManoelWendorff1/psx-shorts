import type { Episode } from '../episodes/schema';

/** Máximo de palavras no texto de um card (o card é rótulo; a frase fica na legenda). */
export const CARD_MAX_WORDS = 6;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const words = (s: string) => norm(s).split(' ').filter(Boolean);

/**
 * Avisos de clareza do HUD (não bloqueiam o render): card longo demais ou repetindo a legenda.
 * Usado pelo HUD (console do navegador) e pelos testes; o QA pode chamar também.
 */
export function lintHud(ep: Pick<Episode, 'id' | 'beats'>): string[] {
  const out: string[] = [];
  ep.beats.forEach((b, i) => {
    if (!b.card) return;
    const where = `${ep.id} · beat ${i}`;
    const n = words(b.card.text).length;
    if (n > CARD_MAX_WORDS) out.push(`${where}: card com ${n} palavras (máx. ${CARD_MAX_WORDS}): "${b.card.text}"`);
    const card = norm(b.card.text);
    const cap = norm(b.caption);
    // Igual à legenda, ou copiando um trecho grande dela (um rótulo curto tirado da fala é ok: "bater e sumir").
    if (card && cap && (card === cap || (words(card).length >= 5 && cap.includes(card)))) {
      out.push(`${where}: card repete a legenda: "${b.card.text}"`);
    }
  });
  return out;
}
