/**
 * Blocos básicos de DSP usados pelos sintetizadores (efeitos, foley, ambiente e trilha).
 * Tudo puro e determinístico.
 */

export const SR = 48000;
export type Buf = Float32Array;
/** Par estéreo [L, R]. */
export type Stereo = [Float32Array, Float32Array];

export const TAU = Math.PI * 2;

export function buf(seconds: number): Buf {
  return new Float32Array(Math.max(1, Math.ceil(seconds * SR)));
}

export function stereo(samples: number): Stereo {
  return [new Float32Array(samples), new Float32Array(samples)];
}

/** Filtro passa-baixa de um polo, in-place. `cut` em Hz (pode variar por amostra). */
export function lowpass(b: Buf, cut: number | ((i: number) => number)): Buf {
  let y = 0;
  const fixed = typeof cut === 'number' ? 1 - Math.exp((-TAU * cut) / SR) : 0;
  for (let i = 0; i < b.length; i++) {
    const a = typeof cut === 'number' ? fixed : 1 - Math.exp((-TAU * cut(i)) / SR);
    y += a * (b[i] - y);
    b[i] = y;
  }
  return b;
}

export function highpass(b: Buf, cut: number): Buf {
  const lp = lowpass(Float32Array.from(b), cut);
  for (let i = 0; i < b.length; i++) b[i] -= lp[i];
  return b;
}

/** Biquad passa-faixa (RBJ, ganho de pico 0 dB), in-place. */
export function bandpass(b: Buf, freq: number, q: number): Buf {
  const w = (TAU * Math.min(freq, SR * 0.45)) / SR;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0, b2 = -alpha / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < b.length; i++) {
    const x = b[i];
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    b[i] = y;
  }
  return b;
}

/** Estado de um biquad passa-faixa para uso amostra a amostra (frequência pode mudar devagar). */
export class BandState {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private b0 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  constructor(freq: number, q: number) {
    this.set(freq, q);
  }
  set(freq: number, q: number): void {
    const w = (TAU * Math.min(freq, SR * 0.45)) / SR;
    const alpha = Math.sin(w) / (2 * q);
    const a0 = 1 + alpha;
    this.b0 = alpha / a0;
    this.b2 = -alpha / a0;
    this.a1 = (-2 * Math.cos(w)) / a0;
    this.a2 = (1 - alpha) / a0;
  }
  step(x: number): number {
    const y = this.b0 * x + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

export function peak(b: Buf): number {
  let m = 0;
  for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
  return m;
}

/** Normaliza o pico para `to` (in-place). */
export function normalize(b: Buf, to = 1): Buf {
  const p = peak(b);
  if (p > 0) for (let i = 0; i < b.length; i++) b[i] *= to / p;
  return b;
}

/** Mixa `src` (mono) em `dst` a partir de `at` segundos. */
export function mixInto(dst: Buf, src: Buf, at: number, gain: number): void {
  const o = Math.floor(at * SR);
  const s = Math.max(0, -o);
  const e = Math.min(src.length, dst.length - o);
  for (let i = s; i < e; i++) dst[o + i] += src[i] * gain;
}

/** Mixa `src` (mono) num par estéreo com pan de potência constante (−1 = esquerda, 1 = direita). */
export function mixPan(dst: Stereo, src: Buf, at: number, gain: number, pan = 0): void {
  const p = (Math.max(-1, Math.min(1, pan)) + 1) * (Math.PI / 4);
  mixInto(dst[0], src, at, gain * Math.cos(p) * Math.SQRT2);
  mixInto(dst[1], src, at, gain * Math.sin(p) * Math.SQRT2);
}

/** Reverberação de sala (Schroeder/Freeverb simplificado). `spread` desloca os atrasos (canal direito). */
export function reverb(input: Buf, wet = 0.14, room = 0.72, damp = 0.35, spread = 0, size = 0.7): Buf {
  const scale = SR / 44100;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491].map((d) => ({ buf: new Float32Array(Math.round((d + spread) * scale * size)), i: 0, f: 0 }));
  const aps = [556, 441].map((d) => ({ buf: new Float32Array(Math.round((d + spread) * scale)), i: 0 }));
  const out = new Float32Array(input.length);
  for (let n = 0; n < input.length; n++) {
    const x = input[n];
    let acc = 0;
    for (const c of combs) {
      const y = c.buf[c.i];
      c.f = y * (1 - damp) + c.f * damp;
      c.buf[c.i] = x + c.f * room;
      c.i = (c.i + 1) % c.buf.length;
      acc += y;
    }
    acc /= combs.length;
    for (const a of aps) {
      const b = a.buf[a.i];
      const y = -acc + b;
      a.buf[a.i] = acc + b * 0.5;
      a.i = (a.i + 1) % a.buf.length;
      acc = y;
    }
    out[n] = x + acc * wet;
  }
  return out;
}

/** Reverb estéreo: atrasos diferentes em L e R (imagem larga a partir de material quase mono). */
export function reverbStereo(s: Stereo, wet: number, room: number, damp: number, size = 0.7): Stereo {
  return [reverb(s[0], wet, room, damp, 0, size), reverb(s[1], wet, room, damp, 23, size)];
}

export const smoothstep = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
