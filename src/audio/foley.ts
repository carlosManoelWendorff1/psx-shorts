/**
 * Foley sintetizado: os sons das AÇÕES (passos, pá, galhos, queda, corpo caindo, tiro com supressor, fogueira).
 * Cada função devolve um buffer mono normalizado (pico 1); o volume final vem da cue.
 */
import { Rng } from '../engine/rng';
import { bandpass, buf, highpass, lowpass, normalize, SR, TAU, type Buf } from './dsp';

/** Estalinhos curtos de folha seca/terra: impulsos filtrados espalhados numa janela. */
function crackles(b: Buf, rng: Rng, at: number, span: number, count: number, freq: [number, number], amp: number): void {
  for (let k = 0; k < count; k++) {
    const o = Math.floor((at + rng.next() * span) * SR);
    const f = rng.range(freq[0], freq[1]);
    const len = Math.floor(rng.range(0.002, 0.007) * SR);
    const a = amp * rng.range(0.3, 1);
    for (let i = 0; i < len && o + i < b.length; i++) {
      const t = i / SR;
      b[o + i] += (rng.next() * 2 - 1) * 0.6 * a * Math.exp(-t * 900) + Math.sin(TAU * f * t) * a * Math.exp(-t * 700);
    }
  }
}

/**
 * Passo na mata: batida grave do calcanhar + folhas secas estalando + roçar curto.
 * `run` = passo de corrida (mais forte, mais curto). `heavy` = bota/armadura (conquistador).
 */
export function footstep(seed: number, run = false, heavy = false): Buf {
  const rng = new Rng(seed);
  const b = buf(0.32);
  const tone = rng.range(70, 110) * (heavy ? 0.8 : 1);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const n = rng.next() * 2 - 1;
    // Calcanhar: ruído grave + tom que cai.
    b[i] = Math.sin(TAU * tone * t * (1 - t * 2)) * Math.exp(-t * (run ? 55 : 40)) * 0.9 + n * Math.exp(-t * 70) * 0.35;
  }
  lowpass(b, 900);
  // Folhas e gravetos sob o pé (o "crunch" que diz "selva").
  const leaf = buf(0.32);
  crackles(leaf, rng, 0.008, run ? 0.07 : 0.11, run ? 10 : 14, [1800, 5200], 0.5);
  // Roçar das folhas (ruído de banda média, curto).
  for (let i = 0; i < leaf.length; i++) {
    const t = i / SR;
    leaf[i] += (rng.next() * 2 - 1) * 0.25 * Math.exp(-Math.pow((t - 0.05) / 0.04, 2));
  }
  bandpass(leaf, 2600, 0.9);
  for (let i = 0; i < b.length; i++) b[i] += leaf[i] * 1.6;
  return normalize(b);
}

/** Rastejar: arrasto do corpo no chão de folhas (swell de ruído + estalinhos), ~0,6 s. */
export function crawlRustle(seed: number): Buf {
  const rng = new Rng(seed);
  const len = 0.6;
  const b = buf(len);
  let lp = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const env = Math.sin((Math.PI * t) / len) ** 2;
    const n = rng.next() * 2 - 1;
    lp += 0.06 * (n - lp);
    b[i] = (n * 0.35 + lp * 1.2) * env;
  }
  bandpass(b, 1500, 0.7);
  crackles(b, rng, 0.05, 0.5, 18, [1500, 4500], 0.25);
  return normalize(b);
}

/** Corpo passando pelo mato (folhas roçando a roupa), ~0,45 s. */
export function brush(seed: number): Buf {
  const rng = new Rng(seed);
  const len = 0.45;
  const b = buf(len);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = (rng.next() * 2 - 1) * Math.pow(Math.sin((Math.PI * t) / len), 3);
  }
  lowpass(b, (i) => 1800 + 2500 * Math.sin((Math.PI * i) / b.length));
  highpass(b, 700);
  lowpass(b, 5000);
  crackles(b, rng, 0.08, 0.3, 8, [2500, 6000], 0.2);
  return normalize(b);
}

/**
 * Pá cavando: "tchk" metálico da lâmina entrando na terra (ressonâncias de 2,2 e 3,7 kHz) + raspar de terra
 * + a terra jogada para o lado caindo (grumos graves) ~0,4 s depois.
 */
export function shovel(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(1.0);
  const f1 = rng.range(2000, 2400), f2 = rng.range(3500, 3900);
  for (let i = 0; i < 0.12 * SR; i++) {
    const t = i / SR;
    const n = rng.next() * 2 - 1;
    b[i] += (Math.sin(TAU * f1 * t) * 0.5 + Math.sin(TAU * f2 * t) * 0.3) * Math.exp(-t * 60) + n * 0.8 * Math.exp(-t * 90);
  }
  // Raspar: ruído de terra (médio-grave) por ~0,18 s.
  const scrape = buf(1.0);
  for (let i = 0; i < 0.22 * SR; i++) {
    const t = i / SR;
    scrape[i] = (rng.next() * 2 - 1) * Math.exp(-Math.pow((t - 0.08) / 0.07, 2)) * (0.6 + 0.4 * Math.sin(TAU * 31 * t));
  }
  lowpass(scrape, 1600);
  highpass(scrape, 180);
  // Terra caindo: grumos.
  const dirt = buf(1.0);
  crackles(dirt, rng, 0.42, 0.3, 40, [250, 1100], 0.5);
  lowpass(dirt, 2500);
  lowpass(b, 5500); // lâmina na terra: sem chiado
  for (let i = 0; i < b.length; i++) b[i] += scrape[i] * 1.4 + dirt[i] * 1.2;
  return normalize(b);
}

/** Galhos e folhas sendo arrumados por cima da armadilha (cobertura), ~0,8 s. */
export function leaves(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(0.8);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = (rng.next() * 2 - 1) * Math.pow(Math.sin((Math.PI * t) / 0.8), 2) * (0.6 + 0.4 * Math.sin(TAU * 7 * t));
  }
  bandpass(b, 2200, 0.6);
  crackles(b, rng, 0.05, 0.7, 22, [1500, 5000], 0.3);
  return normalize(b);
}

/**
 * Armadilha cedendo: estalos secos de galho (impulsos em ressonâncias de madeira), a cobertura de folhas
 * desabando e, ~0,35 s depois, a pancada do corpo no fundo do buraco.
 */
export function trapSpring(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(1.4);
  // Estalos (3 a 6): madeira quebrando.
  let at = 0;
  for (let k = 0; k < 3 + rng.int(4); k++) {
    const o = Math.floor(at * SR);
    const f = rng.range(1400, 3600), body = rng.range(380, 650);
    for (let i = 0; i < 0.06 * SR && o + i < b.length; i++) {
      const t = i / SR;
      b[o + i] += ((rng.next() * 2 - 1) * Math.exp(-t * 400) + Math.sin(TAU * f * t) * Math.exp(-t * 180) * 0.6 + Math.sin(TAU * body * t) * Math.exp(-t * 60) * 0.5) * (k === 0 ? 1 : 0.7);
    }
    at += rng.range(0.025, 0.09);
  }
  lowpass(b, 7000);
  // Folhas desabando.
  const fall = buf(1.4);
  for (let i = 0; i < fall.length; i++) {
    const t = i / SR;
    fall[i] = (rng.next() * 2 - 1) * Math.exp(-Math.pow((t - 0.3) / 0.16, 2)) * 0.5;
  }
  bandpass(fall, 1800, 0.6);
  crackles(fall, rng, 0.15, 0.4, 20, [1200, 4500], 0.25);
  // Corpo caindo no fundo (com as estacas).
  const thud = bodyFall(seed + 7, true);
  for (let i = 0; i < b.length; i++) b[i] += fall[i];
  const o = Math.floor(0.38 * SR);
  for (let i = 0; i < thud.length && o + i < b.length; i++) b[o + i] += thud[i] * 1.1;
  return normalize(b);
}

/** Corpo caindo no chão: baque grave (com pitch caindo) e um segundo toque menor. `heavy` = mais peso. */
export function bodyFall(seed: number, heavy = false): Buf {
  const rng = new Rng(seed);
  const b = buf(0.7);
  const f0 = rng.range(55, 80);
  const hit = (o: number, a: number) => {
    for (let i = 0; o + i < b.length && i < 0.4 * SR; i++) {
      const t = i / SR;
      const n = rng.next() * 2 - 1;
      b[o + i] += (Math.sin(TAU * f0 * t * (1 - t)) * Math.exp(-t * (heavy ? 11 : 16)) + n * 0.5 * Math.exp(-t * 45)) * a;
    }
  };
  hit(0, 1);
  hit(Math.floor(rng.range(0.09, 0.15) * SR), 0.45);
  lowpass(b, 700);
  // Folhas amassadas pelo corpo.
  crackles(b, rng, 0.0, 0.2, 10, [1500, 4000], 0.12);
  return normalize(b);
}

/** Armadura de metal batendo no chão (peitoral, capacete): parciais inarmônicas curtas, vários toques. */
export function armorClatter(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(0.8);
  const base = rng.range(900, 1300);
  const ratios = [1, 2.41, 3.62, 5.08, 6.9];
  for (let k = 0; k < 3; k++) {
    const o = Math.floor((k * rng.range(0.05, 0.14)) * SR);
    const a = k === 0 ? 1 : 0.5;
    for (let i = 0; o + i < b.length && i < 0.5 * SR; i++) {
      const t = i / SR;
      let s = 0;
      for (let r = 0; r < ratios.length; r++) s += Math.sin(TAU * base * ratios[r] * t + r) * Math.exp(-t * (14 + r * 9)) / (r + 1);
      b[o + i] += (s + (rng.next() * 2 - 1) * Math.exp(-t * 300) * 0.5) * a;
    }
  }
  return normalize(b);
}

/** Tilintar de armadura durante a marcha (um passo de um homem de aço), curto. */
export function armorJingle(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(0.25);
  const base = rng.range(1800, 2600);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = (Math.sin(TAU * base * t) * 0.5 + Math.sin(TAU * base * 1.53 * t) * 0.35 + Math.sin(TAU * base * 2.67 * t) * 0.2) * Math.exp(-t * 35) + (rng.next() * 2 - 1) * Math.exp(-t * 120) * 0.3;
  }
  return normalize(b);
}

/**
 * Tiro com supressor: o "pft" (rajada de gás filtrada em 1–5 kHz, ~25 ms) + um sopro grave + o "clec-clec"
 * mecânico do ferrolho ~70 ms depois. Baixo, mas audível e reconhecível.
 */
export function suppressedShot(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(0.4);
  for (let i = 0; i < 0.06 * SR; i++) {
    const t = i / SR;
    const att = Math.min(1, t / 0.0008);
    b[i] = (rng.next() * 2 - 1) * att * Math.exp(-t * 110);
  }
  bandpass(b, rng.range(2200, 2800), 0.8);
  // Sopro grave.
  for (let i = 0; i < 0.05 * SR; i++) {
    const t = i / SR;
    b[i] += Math.sin(TAU * 140 * t) * Math.exp(-t * 70) * 0.5;
  }
  // Mecanismo: dois transientes metálicos (vai e volta do ferrolho).
  for (const [at, a, f] of [[0.065, 0.45, 4300], [0.105, 0.35, 3600]] as const) {
    const o = Math.floor((at + rng.range(-0.006, 0.006)) * SR);
    for (let i = 0; i < 0.03 * SR; i++) {
      const t = i / SR;
      b[o + i] += (Math.sin(TAU * f * t) * 0.7 + (rng.next() * 2 - 1) * 0.5) * Math.exp(-t * 260) * a;
    }
  }
  return normalize(b);
}

/**
 * Fogueira: estalos (Poisson, alguns grandes com "toc" grave) + chiado de lenha + ronco grave da chama tremulando.
 * Buffer contínuo de `seconds` com fade de entrada/saída.
 */
export function fireLoop(seconds: number, seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(seconds);
  let lp = 0, lp2 = 0, flick = 0.5, target = 0.5;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    if (i % 2400 === 0) target = 0.35 + rng.next() * 0.65; // tremular a cada 50 ms
    flick += 0.0004 * (target - flick);
    const n = rng.next() * 2 - 1;
    lp += 0.012 * (n - lp);
    lp2 += 0.012 * (lp - lp2);
    const fade = Math.min(1, t / 0.6, (seconds - t) / 0.6);
    b[i] = (lp2 * 9 * flick + n * 0.02) * fade;
  }
  // Estalos de lenha.
  let t = rng.next() * 0.1;
  while (t < seconds - 0.05) {
    const big = rng.next() < 0.12;
    const o = Math.floor(t * SR);
    const a = big ? rng.range(0.6, 1) : rng.range(0.08, 0.4);
    const f = rng.range(1800, 5000);
    for (let i = 0; i < (big ? 0.03 : 0.008) * SR && o + i < b.length; i++) {
      const tt = i / SR;
      b[o + i] += ((rng.next() * 2 - 1) * Math.exp(-tt * (big ? 250 : 900)) + Math.sin(TAU * f * tt) * Math.exp(-tt * 600) * 0.4 + (big ? Math.sin(TAU * 180 * tt) * Math.exp(-tt * 80) * 0.6 : 0)) * a;
    }
    t += -Math.log(1 - rng.next() * 0.999) / 9; // ~9 estalos/s
  }
  return normalize(b);
}

/**
 * Arcabuz: o chiado da pólvora da caçoleta (~70 ms) e logo o estrondo grave e sujo da pólvora negra,
 * com uma cauda longa rolando pela mata. Bem diferente do estalo seco do fuzil.
 */
export function arquebusShot(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(1.8);
  const pan = Math.floor(0.07 * SR);
  for (let i = 0; i < pan; i++) {
    const t = i / SR;
    b[i] = (rng.next() * 2 - 1) * 0.25 * Math.min(1, t / 0.01);
  }
  highpass(b, 2500);
  const tone = rng.range(48, 62);
  let lp = 0;
  for (let i = pan; i < b.length; i++) {
    const t = (i - pan) / SR;
    const n = rng.next() * 2 - 1;
    lp += 0.08 * (n - lp);
    const boom = Math.sin(TAU * tone * t * (1 - t * 0.4)) * Math.exp(-t * 6);
    const blast = n * Math.exp(-t * 22);
    const roll = lp * 2.2 * Math.exp(-t * 2.2) * (0.6 + 0.4 * Math.sin(t * 17));
    b[i] += boom * 1.1 + blast * 0.9 + roll;
  }
  return normalize(lowpass(b, 3200));
}

/** Vareta socando a bala no cano do arcabuz: toque curto de madeira e metal. */
export function ramrodTap(seed: number): Buf {
  const rng = new Rng(seed);
  const b = buf(0.12);
  const f = rng.range(1400, 1900);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = Math.sin(TAU * f * t) * Math.exp(-t * 70) * 0.6 + Math.sin(TAU * 320 * t) * Math.exp(-t * 90) + (rng.next() * 2 - 1) * Math.exp(-t * 400) * 0.4;
  }
  return normalize(b);
}

export const FOLEY = { footstep, crawlRustle, brush, shovel, leaves, trapSpring, bodyFall, armorClatter, armorJingle, suppressedShot, arquebusShot, ramrodTap } as const;
