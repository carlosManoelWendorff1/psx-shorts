/**
 * Sintetizador de efeitos e trilha, 100% código (sem arquivos de áudio, sem licenças).
 * Tudo determinístico por semente: o mesmo episódio sempre soa igual.
 */
import { Rng } from '../engine/rng';

export { SR, type Buf } from './dsp';
import { buf, highpass, lowpass, SR, TAU, type Buf } from './dsp';
import { armorClatter, armorJingle, arquebusShot, bodyFall, brush, crawlRustle, footstep, leaves, ramrodTap, shovel, suppressedShot, trapSpring } from './foley';

/** Tiro de fuzil. `heavy` = canhão/metralhadora pesada. */
export function shot(seed: number, heavy = false): Buf {
  const rng = new Rng(seed);
  const len = heavy ? 0.9 : 0.45;
  const b = buf(len);
  const tone = heavy ? 55 : 95 + rng.range(-10, 10);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const n = rng.next() * 2 - 1;
    const crack = n * Math.exp(-t * (heavy ? 18 : 38));
    const thump = Math.sin(TAU * tone * t * (1 - t)) * Math.exp(-t * (heavy ? 7 : 22));
    const tail = n * 0.25 * Math.exp(-t * 6); // eco no campo aberto
    b[i] = crack * 0.9 + thump * (heavy ? 1.1 : 0.7) + tail;
  }
  return lowpass(b, heavy ? 2500 : 5200);
}

export function explosion(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(3.2);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const n = rng.next() * 2 - 1;
    b[i] = n * (Math.exp(-t * 1.6) + 0.6 * Math.exp(-t * 25));
  }
  lowpass(b, (i) => 120 + 3500 * Math.exp((-i / SR) * 3));
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = b[i] * 2.2 + Math.sin(TAU * (48 - t * 10) * t) * Math.exp(-t * 2.6) * 0.9;
  }
  return b;
}

/** Chuva de flechas assobiando. */
export function whoosh(seed: number): Buf {
  const rng = new Rng(seed);
  const len = 1.8;
  const b = buf(len);
  for (let i = 0; i < b.length; i++) b[i] = rng.next() * 2 - 1;
  lowpass(b, (i) => 600 + 2600 * Math.sin((Math.PI * i) / b.length));
  highpass(b, 300);
  for (let i = 0; i < b.length; i++) {
    const p = i / b.length;
    b[i] *= Math.pow(Math.sin(Math.PI * p), 2) * 1.6;
  }
  return b;
}

/** Flechas acertando: muitos estalos curtos. */
export function impact(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(0.9);
  for (let k = 0; k < 28; k++) {
    const at = Math.floor(rng.range(0, 0.6) * SR);
    const f = rng.range(180, 420);
    for (let i = 0; i < 0.06 * SR && at + i < b.length; i++) {
      const t = i / SR;
      b[at + i] += (Math.sin(TAU * f * t) * 0.6 + (rng.next() - 0.5)) * Math.exp(-t * 90) * 0.5;
    }
  }
  return b;
}

export function portal(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(4.5);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const p = t / 4.5;
    const env = Math.min(1, t * 1.5) * Math.min(1, (4.5 - t) * 0.8);
    const f = 50 + 260 * p * p;
    let s = 0;
    for (const d of [1, 1.007, 1.5, 2.01]) s += Math.sin(TAU * f * d * t + Math.sin(TAU * 0.3 * t) * 3) / d;
    const shimmer = (rng.next() * 2 - 1) * 0.25 * (0.5 + 0.5 * Math.sin(TAU * 7 * t));
    b[i] = (s * 0.35 + shimmer) * env * (0.7 + 0.3 * Math.sin(TAU * 5.5 * t));
  }
  return lowpass(b, 3000);
}

/** Trompa de guerra medieval ao longe. */
export function horn(_seed: number): Buf {
  const b = buf(3.4);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.45) * Math.min(1, (3.4 - t) / 0.9);
    const vib = 1 + 0.006 * Math.sin(TAU * 5 * t);
    let s = 0;
    for (let k = 1; k <= 8; k++) s += (Math.sin(TAU * 98 * k * vib * t) + 0.5 * Math.sin(TAU * 147 * k * vib * t)) / k;
    b[i] = s * env * 0.35;
  }
  return lowpass(b, 1400);
}

/** Chiado de rádio militar. */
export function radio(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(0.5);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = (rng.next() * 2 - 1) * (t < 0.04 ? 1 : 0.35 * Math.exp(-t * 6)) + (t < 0.03 ? Math.sin(TAU * 1800 * t) * 0.6 : 0);
  }
  return highpass(lowpass(b, 3500), 500);
}

/** Subida de tensão (ruído + tom crescendo). */
export function riser(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(3);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const p = t / 3;
    b[i] = ((rng.next() * 2 - 1) * 0.5 + Math.sin(TAU * (80 + 600 * p * p) * t) * 0.5) * p * p;
  }
  return lowpass(b, (i) => 300 + 5000 * (i / b.length));
}

/** Pancada cinematográfica (corte de cena forte). */
export function boom(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(2.5);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = Math.sin(TAU * (70 * Math.exp(-t * 2) + 30) * t) * Math.exp(-t * 1.8) * 1.2 + (rng.next() * 2 - 1) * Math.exp(-t * 12) * 0.5;
  }
  return lowpass(b, 1800);
}

/** Canhão de navio: estalo da pólvora, pancada grave e trovão rolando (eco na enseada). */
export function cannonBoom(seed: number): Buf {
  const rng = new Rng(seed + 4242);
  const len = 2.8;
  const b = buf(len);
  const f0 = 42 + rng.range(-5, 5);
  let lp = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const n = rng.next() * 2 - 1;
    lp += 0.04 * (n - lp);
    const crack = n * Math.exp(-t * 30) * 0.9;
    const thump = Math.sin(TAU * f0 * t * (1 - 0.25 * t)) * Math.exp(-t * 3.2) * 1.3;
    // Eco: o trovão volta da encosta ~0,35 s depois.
    const echo = t > 0.35 ? lp * 2.4 * Math.exp(-(t - 0.35) * 1.6) * Math.min(1, (t - 0.35) * 8) : 0;
    b[i] = crack + thump + lp * 3 * Math.exp(-t * 2.2) + echo;
  }
  return lowpass(b, (i) => 300 + 3800 * Math.exp((-i / SR) * 6));
}

/** Explosão do paiol: estrondo enorme, sub grave longo, estalos de madeira e destroços caindo na água. */
export function bigExplosion(seed: number): Buf {
  const rng = new Rng(seed + 777);
  const len = 7;
  const b = buf(len);
  let lp = 0, lp2 = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const n = rng.next() * 2 - 1;
    lp += 0.03 * (n - lp);
    lp2 += 0.008 * (n - lp2);
    const blast = n * (Math.exp(-t * 9) * 1.2 + 0.25 * Math.exp(-t * 0.9));
    const sub = Math.sin(TAU * (34 - 8 * Math.min(1, t)) * t) * Math.exp(-t * 0.8) * 1.4;
    const roar = (lp * 2.5 + lp2 * 6) * Math.exp(-t * 0.55);
    b[i] = blast + sub + roar;
  }
  lowpass(b, (i) => 180 + 5200 * Math.exp((-i / SR) * 2.5));
  // Estalos de madeira e respingos de destroços (1–5 s).
  for (let k = 0; k < 40; k++) {
    const at = Math.floor(rng.range(0.4, 5.5) * SR);
    const splash = k % 3 === 0;
    const L = Math.floor((splash ? 0.25 : 0.05) * SR);
    for (let i = 0; i < L && at + i < b.length; i++) {
      const t = i / SR;
      const v = (rng.next() * 2 - 1) * Math.exp(-t * (splash ? 14 : 80)) * (splash ? 0.25 : 0.45);
      b[at + i] += v;
    }
  }
  return b;
}

// ---------- tratamento de voz ----------

/** Reverberação de sala curta (Schroeder/Freeverb simplificado): dá ar e presença à voz. */
export function reverb(input: Buf, wet = 0.14, room = 0.72, damp = 0.35): Buf {
  const scale = SR / 44100;
  const combs = [1116, 1188, 1277, 1356].map((d) => ({ buf: new Float32Array(Math.round(d * scale * 0.7)), i: 0, f: 0 }));
  const aps = [556, 441].map((d) => ({ buf: new Float32Array(Math.round(d * scale)), i: 0 }));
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

/** Compressor suave: segura os picos e encorpa a fala (como num microfone de locução). */
export function compress(b: Buf, threshold = 0.25, ratio = 3, attack = 0.005, release = 0.12): Buf {
  const aA = Math.exp(-1 / (attack * SR)), aR = Math.exp(-1 / (release * SR));
  let env = 0;
  for (let i = 0; i < b.length; i++) {
    const x = Math.abs(b[i]);
    env = x > env ? aA * env + (1 - aA) * x : aR * env + (1 - aR) * x;
    if (env > threshold) b[i] *= Math.pow(threshold / env, 1 - 1 / ratio);
  }
  return b;
}

/** Cadeia da voz: tira o grave sujo, comprime, dá um leve brilho e coloca numa sala pequena. */
export function voiceChain(b: Buf): Buf {
  highpass(b, 85);
  // Brilho: soma um pouco do agudo de volta (≈ presença em 3–5 kHz).
  const air = highpass(Float32Array.from(b), 3500);
  for (let i = 0; i < b.length; i++) b[i] += air[i] * 0.25;
  compress(b);
  return reverb(b);
}

/** Rugido de urso (ou bicho grande): ruído grave com tremor da garganta, sobe e desce em ~2 s. */
export function roar(seed: number): Buf {
  const rng = new Rng(seed + 3131);
  const len = 2.4;
  const b = buf(len);
  let lp = 0, lp2 = 0;
  const f0 = 70 + rng.range(-8, 8);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const p = t / len;
    const env = Math.min(1, t / 0.18) * Math.pow(1 - p, 1.3);
    const n = rng.next() * 2 - 1;
    lp += 0.09 * (n - lp);
    lp2 += 0.02 * (n - lp2);
    const trem = 0.6 + 0.4 * Math.sin(TAU * 27 * t + Math.sin(TAU * 3 * t) * 2);
    const growl = Math.sin(TAU * f0 * (1 + 0.25 * Math.sin(Math.PI * p)) * t) * 0.6;
    b[i] = (lp * 3.2 + lp2 * 5 + growl * Math.abs(lp) * 6) * trem * env;
  }
  return lowpass(b, 1400);
}

/** Pancada de desenho animado (patada, soco): baque grave curto com estalo. */
export function punch(seed: number): Buf {
  const rng = new Rng(seed + 919);
  const b = buf(0.5);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const n = rng.next() * 2 - 1;
    b[i] = Math.sin(TAU * (140 * Math.exp(-t * 12) + 45) * t) * Math.exp(-t * 11) * 1.3 + n * Math.exp(-t * 55) * 0.8;
  }
  return lowpass(b, 3000);
}

/** Sino de luta (gongo de ringue): três batidas metálicas com harmônicos inarmônicos. */
export function bell(seed: number): Buf {
  const rng = new Rng(seed + 5151);
  const b = buf(2.6);
  const parts = [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.93, 0.12]];
  const f0 = 1150 + rng.range(-20, 20);
  for (const hitAt of [0, 0.32, 0.64]) {
    const o = Math.floor(hitAt * SR);
    for (let i = 0; o + i < b.length; i++) {
      const t = i / SR;
      let v = 0;
      for (const [r, a] of parts) v += Math.sin(TAU * f0 * r * t) * a * Math.exp(-t * (2.2 + r * 0.6));
      b[o + i] += v * 0.45 + (i < 200 ? (rng.next() * 2 - 1) * 0.3 * (1 - i / 200) : 0);
    }
  }
  return b;
}

export const SOUNDS = { portal, explosion, horn, whoosh, impact, radio, riser, boom, cannonBoom, bigExplosion, roar, punch, bell } as const;

/** Sons de foley (cues automáticas), por nome. */
export const FOLEY_SOUNDS = {
  suppressed: (s: number) => suppressedShot(s),
  step: (s: number) => footstep(s),
  runStep: (s: number) => footstep(s + 500, true),
  heavyStep: (s: number) => footstep(s + 900, false, true),
  crawl: crawlRustle,
  brush,
  shovel,
  leaves,
  trap: trapSpring,
  bodyfall: (s: number) => bodyFall(s),
  armor: armorClatter,
  jingle: armorJingle,
  arquebus: arquebusShot,
  ramrod: ramrodTap,
} as const;

