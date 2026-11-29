/**
 * Trilha procedural por "momento" (sem samples, sem licença).
 *
 * Cada beat escolhe uma seção — calm, tension, action, epic, sad — pelo `beat.score` ou pelo `mood` +
 * `env.music`. Beats seguidos com a mesma seção viram um trecho contínuo; a grade de compassos (84 bpm, 4/4)
 * recomeça no corte, então o tempo forte cai junto com a troca de cena.
 *
 * Ré menor. Instrumentos sintetizados: pad (serras desafinadas), baixo, dedilhado (Karplus-Strong), flauta
 * (seno + sopro, lembra flauta indígena), trompa, coro ("aah" com formantes) e percussão (taiko, surdo, tom,
 * aro, chocalho, prato, batida de coração, tique).
 * Variação: motivo de 5 notas sorteado por episódio e transformado a cada frase (transposição, inversão,
 * retrógrado, sequência); padrões de percussão sorteados por compasso; viradas a cada 4 compassos.
 * Transições: "swell" (prato ao contrário) antes de subir a energia, pancada no corte para ação/épico,
 * cauda de 1,8 s quando a energia cai.
 */
import type { Beat, Episode, ScoreSection } from '../episodes/schema';
import { hash1, Rng } from '../engine/rng';
import { clamp, type Timeline } from '../engine/timeline';
import { BandState, buf, lowpass, midiHz, mixPan, reverbStereo, SR, stereo, TAU, type Buf, type Stereo } from './dsp';

export const BPM = 84;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const STEP = BEAT / 4; // semicolcheia

// ---------- seção de cada beat ----------

const ENERGY: Record<ScoreSection, number> = { none: 0, sad: 1, calm: 1, tension: 2, action: 3, epic: 3 };

/** Seção da trilha de um beat: explícita (`score`) ou derivada do clima e da intensidade. */
export function sectionFor(b: Pick<Beat, 'score' | 'mood'>, intensity: number): ScoreSection {
  if (b.score) return b.score;
  switch (b.mood) {
    case 'epic':
      return 'epic';
    case 'urgent':
      return 'action';
    case 'tense':
      return intensity >= 0.8 ? 'action' : 'tension';
    case 'whisper':
      return 'tension';
    case 'calm':
      return 'calm';
    default:
      return intensity < 0.35 ? 'calm' : intensity < 0.75 ? 'tension' : 'action';
  }
}

export interface Segment {
  section: ScoreSection;
  start: number;
  end: number;
  /** Ordem do trecho (semente de variação). */
  index: number;
}

/** Junta beats seguidos com a mesma seção em trechos contínuos. */
export function scoreSegments(ep: Episode, tl: Timeline): Segment[] {
  const out: Segment[] = [];
  for (const b of tl.beats) {
    const I = tl.env('music', b.start + b.duration / 2, 0.4);
    const s: ScoreSection = ep.audio.music ? sectionFor(b, I) : 'none';
    const last = out[out.length - 1];
    if (last && last.section === s) last.end = b.end;
    else out.push({ section: s, start: b.start, end: b.end, index: out.length });
  }
  return out;
}

// ---------- harmonia ----------

/** Acordes (MIDI, voicing do pad). */
const CHORDS: Record<string, number[]> = {
  Dm: [50, 57, 62, 65],
  Bb: [46, 53, 58, 62],
  F: [53, 57, 60, 65],
  C: [48, 55, 60, 64],
  A: [45, 52, 57, 61],
  Gm: [43, 50, 55, 58],
  Eb: [51, 55, 58, 63],
};
/** Progressão e compassos por acorde, por seção. */
const PROG: Record<Exclude<ScoreSection, 'none'>, { chords: string[]; bars: number }> = {
  calm: { chords: ['Dm', 'Bb', 'F', 'C'], bars: 2 },
  tension: { chords: ['Dm', 'Dm', 'Eb', 'A'], bars: 2 },
  action: { chords: ['Dm', 'Bb', 'C', 'A'], bars: 1 },
  epic: { chords: ['Bb', 'F', 'C', 'Dm'], bars: 2 },
  sad: { chords: ['Dm', 'Gm', 'Bb', 'A'], bars: 2 },
};
/** Ré menor natural, a partir de D4. */
const SCALE = [62, 64, 65, 67, 69, 70, 72];
const degMidi = (d: number) => SCALE[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
/** Grau da escala da fundamental de cada acorde (para transpor o motivo). */
const ROOT_DEG: Record<string, number> = { Dm: 0, Eb: 1, F: 2, Gm: 3, A: 4, Bb: 5, C: 6 };

/** Motivo: 5 graus + ritmo em colcheias (soma 8 = um compasso). Sorteado por episódio. */
function makeMotif(rng: Rng): { deg: number[]; dur: number[] } {
  const shapes = [[0, 2, 4, 3, 1], [4, 3, 2, 0, 1], [0, -1, 0, 2, 4], [2, 4, 5, 4, 2], [0, 4, 3, 2, 0]];
  const rhythms = [[2, 1, 1, 2, 2], [1, 1, 2, 2, 2], [3, 1, 1, 1, 2], [2, 2, 1, 1, 2]];
  return { deg: shapes[rng.int(shapes.length)], dur: rhythms[rng.int(rhythms.length)] };
}

/** Variação do motivo para a frase `p`: original, inversão, retrógrado, sequência ou eco. */
function vary(m: { deg: number[]; dur: number[] }, p: number, root: number): { deg: number[]; dur: number[] } {
  const v = Math.floor(hash1(p * 3.7 + 1) * 5);
  let deg = [...m.deg];
  let dur = [...m.dur];
  if (v === 1) deg = deg.map((d) => 2 * deg[0] - d); // inversão
  if (v === 2) { deg = deg.reverse(); dur = dur.reverse(); } // retrógrado
  if (v === 3) deg = deg.map((d) => d + 1); // sequência um grau acima
  if (v === 4) { deg = [deg[0], deg[1], deg[0], deg[1], deg[4]]; } // eco
  return { deg: deg.map((d) => d + root), dur };
}

// ---------- instrumentos ----------

const adsr = (t: number, a: number, r: number, len: number) => Math.min(1, t / a) * clamp((len - t) / r, 0, 1);

/** Pad: duas serras desafinadas por nota, filtradas; L e R com desafinações diferentes (largura). */
function pad(notes: number[], dur: number, bright: number, rng: Rng): Stereo {
  const len = dur + 1.6;
  const out: Stereo = [buf(len), buf(len)];
  for (let ch = 0; ch < 2; ch++) {
    const o = out[ch];
    for (const m of notes) {
      const f = midiHz(m);
      const det = [1 + (ch ? 0.0045 : -0.0035), 1 + (ch ? -0.002 : 0.003)];
      const ph = [rng.next(), rng.next()];
      for (let i = 0; i < o.length; i++) {
        let s = 0;
        for (let k = 0; k < 2; k++) {
          ph[k] += (f * det[k]) / SR;
          ph[k] -= Math.floor(ph[k]);
          s += 2 * ph[k] - 1;
        }
        o[i] += s / notes.length;
      }
    }
    lowpass(o, 350 + 2400 * bright);
    lowpass(o, 500 + 3000 * bright);
    for (let i = 0; i < o.length; i++) o[i] *= adsr(i / SR, 1.1, 1.5, len);
  }
  return out;
}

/** Baixo: seno + 2º harmônico com leve saturação. `long` = nota sustentada; senão, pulso curto. */
function bass(m: number, dur: number, long: boolean): Buf {
  const f = midiHz(m);
  const len = long ? dur + 0.4 : Math.min(dur, 0.4) + 0.1;
  const b = buf(len);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const e = long ? adsr(t, 0.05, 0.4, len) : Math.min(1, t / 0.004) * Math.exp(-t * 7);
    b[i] = Math.tanh(1.6 * (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * 2 * f * t))) * e;
  }
  return b;
}

/** Dedilhado (Karplus-Strong): corda pinçada, curta e seca. */
function pluck(m: number, rng: Rng, decay = 0.994): Buf {
  const f = midiHz(m);
  const N = Math.max(2, Math.round(SR / f));
  const line = new Float32Array(N);
  let lp = 0;
  for (let i = 0; i < N; i++) { lp += 0.5 * (rng.next() * 2 - 1 - lp); line[i] = lp; }
  const b = buf(1.2);
  let idx = 0;
  for (let i = 0; i < b.length; i++) {
    const nx = (idx + 1) % N;
    const y = line[idx];
    line[idx] = decay * 0.5 * (y + line[nx]);
    idx = nx;
    b[i] = y * Math.min(1, (b.length - i) / 2000);
  }
  return b;
}

/** Flauta: seno + harmônicos fracos, vibrato depois de 0,15 s e sopro filtrado em volta da nota. */
function flute(m: number, dur: number, rng: Rng): Buf {
  const f = midiHz(m);
  const len = dur + 0.25;
  const b = buf(len);
  const breath = new BandState(f * 2, 2);
  let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const vib = 1 + 0.006 * Math.sin(TAU * 5.2 * t) * Math.min(1, Math.max(0, (t - 0.15) / 0.3));
    ph += (TAU * f * vib) / SR;
    const e = adsr(t, 0.06, 0.22, len);
    b[i] = (Math.sin(ph) + 0.12 * Math.sin(2 * ph) + 0.04 * Math.sin(3 * ph) + breath.step(rng.next() * 2 - 1) * 0.5 * (0.4 + 0.6 * Math.exp(-t * 8))) * e;
  }
  return b;
}

/** Trompa: serras desafinadas com filtro que abre no ataque. */
function horn(m: number, dur: number): Buf {
  const f = midiHz(m);
  const len = dur + 0.35;
  const b = buf(len);
  const ph = [0, 0.3, 0.6];
  let y1 = 0, y2 = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    let s = 0;
    for (let k = 0; k < 3; k++) {
      ph[k] += (f * (1 + (k - 1) * 0.003)) / SR;
      ph[k] -= Math.floor(ph[k]);
      s += 2 * ph[k] - 1;
    }
    const cut = 400 + 1800 * Math.min(1, t / 0.12) * (0.7 + 0.3 * Math.exp(-t * 2));
    const a = 1 - Math.exp((-TAU * cut) / SR);
    y1 += a * (s / 3 - y1);
    y2 += a * (y1 - y2);
    b[i] = y2 * adsr(t, 0.09, 0.3, len);
  }
  return b;
}

/** Coro "aah": serra com vibrato por dois formantes (700 e 1150 Hz). */
function choir(notes: number[], dur: number): Stereo {
  const len = dur + 1.2;
  const out: Stereo = [buf(len), buf(len)];
  for (let ch = 0; ch < 2; ch++) {
    const raw = buf(len);
    for (const [n, m] of notes.entries()) {
      const f = midiHz(m);
      let ph = n * 0.17 + ch * 0.4;
      for (let i = 0; i < raw.length; i++) {
        const t = i / SR;
        ph += (f * (1 + 0.004 * Math.sin(TAU * (4.6 + n * 0.3 + ch * 0.2) * t))) / SR;
        ph -= Math.floor(ph);
        raw[i] += (2 * ph - 1) / notes.length;
      }
    }
    const A = new BandState(700, 4), B = new BandState(1150, 5);
    for (let i = 0; i < raw.length; i++) out[ch][i] = (A.step(raw[i]) + 0.6 * B.step(raw[i])) * adsr(i / SR, 0.9, 1.0, len) * 2.5;
  }
  return out;
}

/** Percussão. */
function drum(kind: 'taiko' | 'surdo' | 'tom' | 'rim' | 'shaker' | 'crash' | 'heart' | 'tick', rng: Rng, pitch = 1): Buf {
  const lens = { taiko: 0.9, surdo: 1.1, tom: 0.5, rim: 0.12, shaker: 0.09, crash: 2.6, heart: 0.5, tick: 0.04 };
  const b = buf(lens[kind]);
  let lp = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const n = rng.next() * 2 - 1;
    switch (kind) {
      case 'taiko':
        lp += 0.08 * (n - lp);
        b[i] = (Math.sin(TAU * (62 * pitch) * t * (1 - 0.35 * t)) * Math.exp(-t * 5.5) + lp * 2.2 * Math.exp(-t * 25)) * 1.1;
        break;
      case 'surdo':
        b[i] = Math.sin(TAU * 48 * pitch * t * (1 - 0.2 * t)) * Math.exp(-t * 3.2) + n * 0.15 * Math.exp(-t * 40);
        break;
      case 'tom':
        b[i] = Math.sin(TAU * 120 * pitch * t * (1 - 0.6 * t)) * Math.exp(-t * 9) + n * 0.2 * Math.exp(-t * 50);
        break;
      case 'rim':
        b[i] = (Math.sin(TAU * 820 * t) * 0.6 + n * 0.9) * Math.exp(-t * 55);
        break;
      case 'shaker': {
        const e = Math.min(1, t / 0.012) * Math.exp(-t * 45);
        lp += 0.5 * (n - lp);
        b[i] = (n - lp) * e;
        break;
      }
      case 'crash':
        lp += 0.3 * (n - lp);
        b[i] = (n - lp) * Math.exp(-t * 1.6) * 0.6;
        break;
      case 'heart': {
        const h = (u: number) => (u >= 0 ? Math.sin(TAU * 52 * u) * Math.exp(-u * 18) : 0);
        b[i] = h(t) + 0.7 * h(t - 0.24);
        break;
      }
      case 'tick':
        b[i] = (n * 0.6 + Math.sin(TAU * 3100 * t)) * Math.exp(-t * 180);
        break;
    }
  }
  return b;
}

/** "Prato ao contrário": swell de ruído que sobe até o corte. */
function swell(seconds: number, rng: Rng): Buf {
  const b = buf(seconds);
  let lp = 0;
  for (let i = 0; i < b.length; i++) {
    const p = i / b.length;
    lp += (0.05 + 0.5 * p) * (rng.next() * 2 - 1 - lp);
    b[i] = lp * p * p * p;
  }
  return b;
}

// ---------- seções ----------

interface Ctx {
  out: Stereo;
  /** Início do trecho no buffer `out` (s). */
  t0: number;
  rng: Rng;
  motif: { deg: number[]; dur: number[] };
  I: (t: number) => number;
  seg: Segment;
}

const addS = (c: Ctx, s: Stereo, at: number, g: number) => {
  mixPan(c.out, s[0], at - c.t0, g, -1);
  mixPan(c.out, s[1], at - c.t0, g, 1);
};
const add = (c: Ctx, b: Buf, at: number, g: number, pan = 0) => mixPan(c.out, b, at - c.t0, g, pan);

/** Toca uma frase do motivo (2 compassos: pergunta + resposta resolvendo na tônica). */
function phrase(c: Ctx, at: number, p: number, root: number, inst: 'flute' | 'horn' | 'pluck', g: number, stretch = 1) {
  const a = vary(c.motif, p, root);
  const b = vary(c.motif, p + 11, root);
  b.deg[b.deg.length - 1] = Math.round(b.deg[b.deg.length - 1] / 7) * 7; // resposta termina na tônica
  let t = at;
  for (const m of [a, b])
    m.deg.forEach((d, k) => {
      const dur = m.dur[k] * (BEAT / 2) * stretch;
      const midi = degMidi(d) + (inst === 'horn' ? -12 : 0);
      const n = inst === 'flute' ? flute(midi, dur * 0.95, c.rng) : inst === 'horn' ? horn(midi, dur * 0.9) : pluck(midi, c.rng);
      add(c, n, t, g * (k === 0 ? 1 : 0.85), inst === 'flute' ? 0.25 : -0.15);
      t += dur;
    });
}

function renderSection(c: Ctx): void {
  const { seg, rng } = c;
  if (seg.section === 'none') return;
  const P = PROG[seg.section];
  const bars = Math.ceil((seg.end - seg.start) / BAR);
  const sec = seg.section;
  for (let bar = 0; bar < bars; bar++) {
    const tb = seg.start + bar * BAR;
    if (tb >= seg.end) break;
    const I = c.I(tb);
    const ci = Math.floor(bar / P.bars) % P.chords.length;
    const name = P.chords[ci];
    const chord = CHORDS[name];
    const root = chord[0] - 12;
    const chordStart = bar % P.bars === 0;
    const variant = Math.floor(hash1(seg.index * 31 + bar * 7.3) * 4);
    const fill = bar % 4 === 3;

    // Harmonia (pad + baixo) no início de cada acorde.
    if (chordStart) {
      const dur = P.bars * BAR;
      const bright = { calm: 0.25, tension: 0.12, action: 0.5, epic: 0.45, sad: 0.15 }[sec];
      addS(c, pad(chord, dur, bright, rng), tb, sec === 'action' ? 0.16 : 0.2);
      if (sec === 'epic') addS(c, choir(chord.map((m) => m + 12), dur), tb, 0.1 * (0.5 + I));
      if (sec !== 'action' && sec !== 'tension') add(c, bass(root, dur, true), tb, sec === 'epic' ? 0.32 : 0.22);
    }
    // Pancada + prato no corte para ação/épico.
    if (bar === 0 && (sec === 'action' || sec === 'epic')) {
      add(c, drum('taiko', rng, 0.8), tb, 0.55);
      add(c, drum('crash', rng), tb, 0.12, 0.3);
    }

    switch (sec) {
      case 'calm': {
        if (bar % 4 === 0 && I >= 0.2) phrase(c, tb + BEAT * 0.5, seg.index * 10 + bar, ROOT_DEG[name] % 3, 'flute', 0.16);
        if (I > 0.3) for (let q = 0; q < 4; q++) if (hash1(bar * 4 + q + seg.index) > 0.35) add(c, pluck(chord[1 + ((q + bar) % 3)], rng), tb + q * BEAT + (q % 2) * STEP, 0.07, 0.4);
        if (I > 0.42) for (let s = 0; s < 8; s++) add(c, drum('shaker', rng), tb + s * 2 * STEP, s % 2 ? 0.025 : 0.04, -0.3);
        break;
      }
      case 'sad': {
        if (bar % 4 === 0) phrase(c, tb + BEAT, seg.index * 10 + bar, ROOT_DEG[name] % 3, 'flute', 0.16, 1.6);
        for (let s = 0; s < 8; s++) if (s % 2 === 0 || hash1(bar * 8 + s) > 0.7) add(c, pluck(chord[1 + (s % 3)] + (s > 4 ? 12 : 0), rng, 0.996), tb + s * 2 * STEP, 0.05, 0.35);
        break;
      }
      case 'tension': {
        // Pulso de baixo em colcheias, com acentos que mudam por compasso.
        const acc = [[0, 3, 6], [0, 4, 6], [0, 2, 5, 6], [0, 3, 5]][variant];
        for (let e = 0; e < 8; e++) add(c, bass(root + (e === 7 && variant === 2 ? 1 : 0), BEAT / 2, false), tb + e * BEAT / 2, (acc.includes(e) ? 0.26 : 0.13) * (0.5 + 0.6 * I));
        // Batida de coração no 1 (e no 3 quando aperta).
        add(c, drum('heart', rng), tb, 0.35 * (0.4 + I));
        if (I > 0.6) add(c, drum('heart', rng), tb + 2 * BEAT, 0.25 * I);
        // Tique em semicolcheias com acentos sorteados.
        if (I > 0.5) for (let s = 0; s < 16; s++) if (hash1(bar * 16 + s + seg.index * 3) > 0.45) add(c, drum('tick', rng), tb + s * STEP, s % 4 === 0 ? 0.05 : 0.025, 0.5);
        if (I > 0.65 && bar % 2 === 1) add(c, drum('tom', rng, 0.8), tb + 2 * BEAT, 0.22);
        // Cluster agudo tremulando (lá + si bemol): desconforto.
        if (chordStart && I > 0.45) addS(c, pad([81, 82], P.bars * BAR, 0.05, rng), tb, 0.05 * I);
        // Fragmento do motivo no dedilhado.
        if (bar % 2 === 1) {
          const v = vary(c.motif, seg.index * 5 + bar, 0);
          for (let k = 0; k < 3; k++) add(c, pluck(degMidi(v.deg[k]) - 12, rng, 0.99), tb + BEAT * (1 + k * 0.75), 0.09, -0.35);
        }
        break;
      }
      case 'action': {
        // Baixo em colcheias (fundamental e oitava).
        for (let e = 0; e < 8; e++) add(c, bass(root + (e % 4 === 3 ? 12 : 0), BEAT / 2, false), tb + e * BEAT / 2, 0.24);
        // Ostinato dedilhado em semicolcheias.
        const pat = [[0, 2, 1, 2], [0, 1, 2, 3], [0, 3, 2, 1], [0, 2, 3, 2]][variant];
        for (let s = 0; s < 16; s++) add(c, pluck(chord[pat[s % 4]] + 12, rng, 0.985), tb + s * STEP, s % 4 === 0 ? 0.09 : 0.06, 0.35 * (s % 2 ? 1 : -1));
        // Percussão: 4 padrões de taiko, surdo no 1, aro no 2 e 4, chocalho, virada a cada 4 compassos.
        const taikos = [[0, 6, 10], [0, 3, 8, 11], [0, 7, 10, 14], [0, 4, 6, 12]][variant];
        for (const s of taikos) add(c, drum('taiko', rng, s ? 1.1 : 1), tb + s * STEP, s ? 0.3 : 0.4, (hash1(s + bar) - 0.5) * 0.6);
        add(c, drum('surdo', rng), tb, 0.35);
        for (const s of [4, 12]) add(c, drum('rim', rng), tb + s * STEP, 0.12, 0.15);
        for (let s = 0; s < 16; s++) add(c, drum('shaker', rng), tb + s * STEP, s % 2 ? 0.025 : 0.045, -0.4);
        if (fill) for (let s = 12; s < 16; s++) add(c, drum('tom', rng, 1.4 - (s - 12) * 0.15), tb + s * STEP, 0.25, (s - 13.5) * 0.3);
        if (bar % 4 === 0 && bar > 0) add(c, drum('crash', rng), tb, 0.09, -0.3);
        if (bar % 4 === 2 && I > 0.7) phrase(c, tb, seg.index * 10 + bar, ROOT_DEG[name], 'horn', 0.12);
        break;
      }
      case 'epic': {
        // Taiko no 1 e no 3 (com "flam"), surdo, prato no começo da frase; trompa canta o motivo alargado.
        for (const q of [0, 2]) {
          add(c, drum('taiko', rng, 0.9), tb + q * BEAT, 0.45, -0.2);
          add(c, drum('taiko', rng, 1.0), tb + q * BEAT + 0.03, 0.25, 0.2);
        }
        add(c, drum('surdo', rng, 0.9), tb, 0.35);
        if (variant >= 2) add(c, drum('tom', rng), tb + 3.5 * BEAT, 0.2);
        if (bar % 4 === 0) add(c, drum('crash', rng), tb, 0.1, 0.25);
        if (bar % 4 === 0) phrase(c, tb, seg.index * 10 + bar, ROOT_DEG[name] % 4, 'horn', 0.15 * (0.6 + 0.6 * I), 2);
        if (fill) for (let s = 8; s < 16; s += 2) add(c, drum('taiko', rng, 1.2), tb + s * STEP, 0.2 + s * 0.01);
        break;
      }
    }
  }
}

/**
 * Trilha completa em estéreo. `intensityAt` = env.music (0..1): escolhe a seção (com o mood) e controla
 * a densidade e o volume dentro dela.
 */
export function score(ep: Episode, tl: Timeline, samples: number, seed = 1): Stereo {
  const out = stereo(samples);
  const segs = scoreSegments(ep, tl);
  const motif = makeMotif(new Rng(seed * 101 + 7));
  const I = (t: number) => clamp(tl.env('music', t, 0.4), 0, 1);
  const TAIL = 1.8;
  segs.forEach((seg, si) => {
    if (seg.section === 'none') return;
    const t0 = seg.start;
    const len = seg.end - seg.start + TAIL + 2.5;
    const tmp = stereo(Math.ceil(len * SR));
    const rng = new Rng(seed * 7 + si * 131);
    renderSection({ out: tmp, t0, rng, motif, I, seg });
    // Envelope do trecho: entrada curta e cauda que se apaga depois do fim.
    const prev = segs[si - 1];
    const fadeIn = prev && ENERGY[prev.section] >= ENERGY[seg.section] ? 0.6 : 0.05;
    for (let ch = 0; ch < 2; ch++) {
      const b = tmp[ch];
      for (let i = 0; i < b.length; i++) {
        const t = i / SR;
        const after = t - (seg.end - seg.start);
        b[i] *= Math.min(1, t / fadeIn) * (after <= 0 ? 1 : Math.max(0, Math.cos((Math.PI / 2) * Math.min(1, after / TAIL))));
      }
      const o = Math.floor(t0 * SR);
      for (let i = 0; i < b.length && o + i < samples; i++) out[ch][o + i] += b[i];
    }
    // Subindo a energia: swell que chega no corte.
    if (prev && ENERGY[seg.section] > ENERGY[prev.section]) {
      const sw = swell(1.6, rng);
      mixPan(out, sw, Math.max(0, t0 - 1.6), 0.18, -0.2);
    }
  });
  // Volume geral acompanha a intensidade (fade final, momentos contidos).
  for (let i = 0; i < samples; i += 480) {
    const g = 0.5 + 0.5 * I(i / SR);
    for (let k = i; k < Math.min(samples, i + 480); k++) { out[0][k] *= g; out[1][k] *= g; }
  }
  return reverbStereo(out, 0.35, 0.8, 0.4, 0.9);
}
