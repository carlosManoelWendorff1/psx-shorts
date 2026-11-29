import { describe, expect, it } from 'vitest';
import { integratedLoudness, normalizeLoudness, truePeak, samplePeak } from './loudness';

const SR = 48000;
const sine = (freq: number, amp: number, seconds: number, phase = 0): Float32Array => {
  const b = new Float32Array(Math.round(seconds * SR));
  for (let i = 0; i < b.length; i++) b[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR + phase);
  return b;
};

describe('loudness EBU R128', () => {
  it('seno de 1 kHz a −20 dBFS (mono) mede −23 LUFS', () => {
    // Na BS.1770 a ponderação K vale ~0 dB em 1 kHz: −20 dBFS de pico = −23,01 dB RMS → −23,0 LUFS.
    const l = integratedLoudness([sine(1000, 0.1, 5)], SR);
    expect(l).toBeCloseTo(-23.0, 1);
  });

  it('seno de 997 Hz a −20 dBFS em L e R mede −20 LUFS (EBU Tech 3341, caso 1 deslocado)', () => {
    const s = sine(997, 0.1, 10);
    expect(integratedLoudness([s, Float32Array.from(s)], SR)).toBeCloseTo(-20.0, 1);
  });

  it('a porta ignora o silêncio (mesmo valor com 10 s de silêncio no meio)', () => {
    const a = sine(1000, 0.1, 4);
    const withGap = new Float32Array(a.length * 2 + 10 * SR);
    withGap.set(a, 0);
    withGap.set(a, a.length + 10 * SR);
    // Sem porta seria −23 − 10·log10(18/8) ≈ −26,5. Com porta só sobra o efeito dos blocos de borda (< 0,25 LU).
    const l = integratedLoudness([withGap], SR);
    expect(l).toBeGreaterThan(-23.25);
    expect(l).toBeLessThan(-22.9);
  });

  it('a porta relativa descarta trechos 20 dB mais baixos', () => {
    const loud = sine(1000, 0.1, 6);
    const quiet = sine(1000, 0.01, 6); // −43 LUFS: abaixo da porta relativa (≈ −33)
    const b = new Float32Array(loud.length + quiet.length);
    b.set(loud, 0);
    b.set(quiet, loud.length);
    expect(integratedLoudness([b], SR)).toBeCloseTo(-23.0, 0);
  });

  it('pico verdadeiro acha o pico entre amostras (seno em fs/4 com fase de 45°)', () => {
    // Amostras em ±0,707·A, mas o pico real do sinal é A.
    const s = sine(SR / 4, 0.5, 1, Math.PI / 4);
    expect(samplePeak([s])).toBeCloseTo(-9.03, 1);
    expect(truePeak([s])).toBeGreaterThan(-6.4);
    expect(truePeak([s])).toBeLessThan(-5.6);
  });

  it('normaliza para −14 LUFS sem passar de −1 dBTP', () => {
    // Fala simulada: seno modulado com picos fortes.
    const b = new Float32Array(8 * SR);
    for (let i = 0; i < b.length; i++) {
      const t = i / SR;
      b[i] = 0.05 * Math.sin(2 * Math.PI * 220 * t) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 3 * t)) + (i % SR < 200 ? 0.3 : 0);
    }
    const r = normalizeLoudness([b], SR, -14, -1);
    expect(r.after).toBeGreaterThan(-14.3);
    expect(r.after).toBeLessThan(-13.7);
    expect(r.truePeak).toBeLessThanOrEqual(-1);
  });
});
