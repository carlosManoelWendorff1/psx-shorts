import { describe, expect, it } from 'vitest';
import { beatSegments, captionReadTime, captionWindow, fmtTime, parseBeatList, parseEbur128, segmentFrames } from './beats';

describe('parseBeatList', () => {
  it('aceita número, lista e intervalos', () => {
    expect(parseBeatList('3', 10)).toEqual([3]);
    expect(parseBeatList('3,5-7', 10)).toEqual([3, 5, 6, 7]);
    expect(parseBeatList(' 5 - 7 ,1,1', 10)).toEqual([1, 5, 6, 7]);
  });
  it('rejeita lixo, intervalo invertido e beat inexistente', () => {
    expect(() => parseBeatList('a', 10)).toThrow(/inválido/);
    expect(() => parseBeatList('7-5', 10)).toThrow(/invertido/);
    expect(() => parseBeatList('10', 10)).toThrow(/não existe/);
    expect(() => parseBeatList('', 10)).toThrow(/Nenhum/);
  });
});

describe('beatSegments / segmentFrames', () => {
  const beats = [
    { start: 0, end: 2 },
    { start: 2, end: 5 },
    { start: 5, end: 6 },
    { start: 6, end: 9 },
  ];
  it('emenda beats vizinhos', () => {
    expect(beatSegments([1, 2], beats)).toEqual([{ start: 2, end: 6 }]);
    expect(beatSegments([0, 2, 3], beats)).toEqual([
      { start: 0, end: 2 },
      { start: 5, end: 9 },
    ]);
  });
  it('gera os quadros de cada trecho, com passo', () => {
    expect(segmentFrames([{ start: 0, end: 0.2 }], 30, 1000)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(segmentFrames([{ start: 0, end: 0.2 }], 30, 1000, 2)).toEqual([0, 2, 4]);
    expect(segmentFrames([{ start: 1, end: 2 }], 30, 40)).toHaveLength(10);
  });
});

describe('legenda', () => {
  it('janela segue as contas do HUD', () => {
    expect(captionWindow(6, 4)).toBeCloseTo(4.7);
    expect(captionWindow(3, 4)).toBeCloseTo(2.65);
    expect(captionWindow(4)).toBeCloseTo(0.55 * 4 + 0.7);
  });
  it('tempo de leitura ignora o nome do personagem', () => {
    expect(captionReadTime('BAIANO: oi', 2)).toBe(1);
    expect(captionReadTime('x'.repeat(34))).toBe(2);
  });
});

describe('parseEbur128', () => {
  const stderr = `[Parsed_ebur128_0 @ 000] t: 10.0  M: -20.1 S: -21.0
[Parsed_ebur128_0 @ 000] Summary:

  Integrated loudness:
    I:         -21.1 LUFS
    Threshold: -31.4 LUFS

  Loudness range:
    LRA:         6.2 LU
    Threshold:  -41.5 LUFS

  True peak:
    Peak:       -3.4 dBFS
`;
  it('lê I, LRA e pico', () => {
    expect(parseEbur128(stderr)).toEqual({ integrated: -21.1, lra: 6.2, truePeak: -3.4 });
  });
  it('sem resumo → null', () => {
    expect(parseEbur128('nada')).toBeNull();
  });
});

it('fmtTime', () => {
  expect(fmtTime(77.25)).toBe('1:17.3');
  expect(fmtTime(5)).toBe('0:05.0');
});
