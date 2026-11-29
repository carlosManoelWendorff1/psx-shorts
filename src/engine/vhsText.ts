/**
 * Tipografia "fita VHS" do canal, compartilhada pelo HUD dos vídeos (gancho, vinheta, cartão final)
 * e pelas peças de identidade visual (`src/brand.ts`). Assim o vídeo e a capa têm a mesma cara.
 */
import { hash1 } from './rng';

export const VHS_FONT = '"VT323", monospace';
export const CHANNEL = 'CENÁRIO IMPOSSÍVEL';

/** Texto com contorno preto grosso (legível sobre qualquer imagem). Usa o `textAlign` atual. */
export function outlined(g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, stroke: number) {
  g.lineJoin = 'round';
  g.lineWidth = stroke;
  g.strokeStyle = '#000';
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
}

/** Título grande com separação de cor (vermelho/ciano) de fita gasta. `split` aumenta a separação (glitch). */
export function title(g: CanvasRenderingContext2D, x: number, y: number, size: number, text: string, split = 1) {
  g.font = `${size}px ${VHS_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const off = size * 0.035 * split;
  const a = g.globalAlpha;
  g.globalAlpha = a * 0.85;
  g.fillStyle = '#ff2a2a';
  g.fillText(text, x - off, y);
  g.fillStyle = '#2ad8ff';
  g.fillText(text, x + off, y);
  g.globalAlpha = a;
  outlined(g, text, x, y, '#f2ecd8', size * 0.09);
}

/** Subtítulo amarelo-fita, centralizado. */
export function subtitle(g: CanvasRenderingContext2D, x: number, y: number, size: number, text: string, color = '#e8c25a') {
  g.font = `${size}px ${VHS_FONT}`;
  g.textAlign = 'center';
  outlined(g, text, x, y, color, size * 0.14);
}

/** Selo "● REC" de câmera VHS. `blink` (opcional) = instante t, para a bolinha piscar. */
export function rec(g: CanvasRenderingContext2D, x: number, y: number, s: number, blink?: number) {
  if (blink === undefined || Math.floor(blink * 2) % 2 === 0) {
    g.fillStyle = '#e02424';
    g.beginPath();
    g.arc(x + 14 * s, y - 12 * s, 12 * s, 0, Math.PI * 2);
    g.fill();
  }
  g.font = `${44 * s}px ${VHS_FONT}`;
  g.textAlign = 'left';
  outlined(g, 'REC', x + 34 * s, y, '#f2ecd8', 5 * s);
}

/**
 * Glitch de fita: desenha `draw()` em faixas horizontais, cada uma deslocada para o lado
 * (ruído determinístico pelo quadro), mais linhas de "tracking". `amount` 0 = limpo, 1 = forte.
 * A região afetada vai de `y0` a `y1` (pixels); `width` = largura do quadro.
 */
export function glitchBands(
  g: CanvasRenderingContext2D,
  draw: () => void,
  opts: { y0: number; y1: number; width: number; t: number; amount: number; scale: number },
) {
  const { y0, y1, width, t, amount, scale } = opts;
  if (amount <= 0.01) { draw(); return; }
  const frame = Math.floor(t * 30);
  const bands = 9;
  const bh = (y1 - y0) / bands;
  for (let i = 0; i < bands; i++) {
    const n = hash1(frame * 13.7 + i * 3.1);
    // Só algumas faixas "pulam"; as outras ficam no lugar.
    const dx = n > 0.55 ? (hash1(frame * 7.3 + i) - 0.5) * 90 * scale * amount : 0;
    g.save();
    g.beginPath();
    g.rect(0, y0 + i * bh, width, bh + 1);
    g.clip();
    g.translate(dx, 0);
    draw();
    g.restore();
  }
  // Linhas de tracking (brancas, finas, atravessando a área).
  g.save();
  for (let i = 0; i < 3; i++) {
    const n = hash1(frame * 5.9 + i * 11.3);
    if (n < 1 - amount * 0.8) continue;
    g.globalAlpha = 0.25 + 0.35 * amount;
    g.fillStyle = '#f2ecd8';
    g.fillRect(0, y0 + n * (y1 - y0), width, (2 + 4 * hash1(frame + i)) * scale);
  }
  g.restore();
}
