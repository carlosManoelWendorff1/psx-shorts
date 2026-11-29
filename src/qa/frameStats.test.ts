import { describe, expect, it } from 'vitest';
import { classifyFrame, lumaStats } from './frameStats';

/** Imagem RGBA w×h preenchida por uma função de cor. */
function img(w: number, h: number, f: (x: number, y: number) => [number, number, number]): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = f(x, y);
      d.set([r, g, b, 255], (y * w + x) * 4);
    }
  return d;
}

describe('lumaStats', () => {
  it('preto, branco e xadrez', () => {
    expect(lumaStats(img(8, 8, () => [0, 0, 0]), 8, 8)).toMatchObject({ mean: 0, std: 0, detail: 0 });
    expect(lumaStats(img(8, 8, () => [255, 255, 255]), 8, 8).mean).toBeCloseTo(1);
    const chess = lumaStats(img(8, 8, (x, y) => ((x + y) % 2 ? [255, 255, 255] : [0, 0, 0])), 8, 8);
    expect(chess.mean).toBeCloseTo(0.5);
    expect(chess.std).toBeCloseTo(0.5);
    expect(chess.detail).toBeCloseTo(2);
  });
  it('respeita a região', () => {
    // metade esquerda preta, direita branca
    const d = img(10, 10, (x) => (x < 5 ? [0, 0, 0] : [255, 255, 255]));
    expect(lumaStats(d, 10, 10, { x0: 0, y0: 0, x1: 0.5, y1: 1 }).mean).toBe(0);
    expect(lumaStats(d, 10, 10, { x0: 0.5, y0: 0, x1: 1, y1: 1 }).mean).toBeCloseTo(1);
  });
  it('verde pesa mais que azul (Rec. 709)', () => {
    const g = lumaStats(img(2, 2, () => [0, 255, 0]), 2, 2).mean;
    const b = lumaStats(img(2, 2, () => [0, 0, 255]), 2, 2).mean;
    expect(g).toBeGreaterThan(b * 5);
  });
});

describe('classifyFrame', () => {
  const codes = (mean: number, std: number) => classifyFrame({ mean, std, detail: 0 }).map((i) => `${i.severity}:${i.code}`);
  it('quase preto é erro e não acusa uniformidade junto', () => {
    expect(codes(0.02, 0.001)).toEqual(['error:black']);
  });
  it('escuro é aviso', () => {
    expect(codes(0.08, 0.1)).toEqual(['warning:dark']);
  });
  it('uniforme (luneta toda verde) é erro; pouco contraste é aviso', () => {
    expect(codes(0.4, 0.01)).toEqual(['error:uniform']);
    expect(codes(0.4, 0.03)).toEqual(['warning:flat']);
  });
  it('quadro normal passa', () => {
    expect(codes(0.25, 0.09)).toEqual([]);
  });
});
