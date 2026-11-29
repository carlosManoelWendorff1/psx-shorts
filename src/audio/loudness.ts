/**
 * Medição de loudness EBU R128 / ITU-R BS.1770-4, em TypeScript puro (sem dependências).
 *
 *  - Ponderação K: filtro de prateleira (+4 dB acima de ~1,7 kHz, "cabeça") + passa-alta de ~38 Hz (RLB).
 *  - Integrada (LUFS): blocos de 400 ms com 75% de sobreposição, porta absoluta −70 LUFS
 *    e porta relativa −10 LU (silêncio e respiros não puxam a média para baixo).
 *  - Pico verdadeiro (dBTP): sobreamostragem 4× com FIR polifásico (48 taps), como o anexo 2 da BS.1770.
 *  - Limitador de pico verdadeiro com antecipação (lookahead), para fechar o mix em −1 dBTP.
 *
 * Canais: mono ou estéreo (L/R com peso 1,0 cada, como a norma).
 */

export type Channels = Float32Array[];

const LN10_20 = Math.LN10 / 20;
export const dbToGain = (db: number): number => Math.exp(db * LN10_20);
export const gainToDb = (g: number): number => (g > 0 ? 20 * Math.log10(g) : -Infinity);

interface Biquad {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

/** Coeficientes da ponderação K para qualquer taxa de amostragem (mesma derivação do libebur128). */
export function kWeightingCoefs(sr: number): [Biquad, Biquad] {
  // Estágio 1: prateleira alta (efeito acústico da cabeça).
  let f0 = 1681.974450955533;
  const G = 3.999843853973347;
  let Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / sr);
  const Vh = Math.pow(10, G / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const shelf: Biquad = {
    b0: (Vh + (Vb * K) / Q + K * K) / a0,
    b1: (2 * (K * K - Vh)) / a0,
    b2: (Vh - (Vb * K) / Q + K * K) / a0,
    a1: (2 * (K * K - 1)) / a0,
    a2: (1 - K / Q + K * K) / a0,
  };
  // Estágio 2: passa-alta (curva RLB).
  f0 = 38.13547087602444;
  Q = 0.5003270373238773;
  K = Math.tan((Math.PI * f0) / sr);
  a0 = 1 + K / Q + K * K;
  const hp: Biquad = { b0: 1, b1: -2, b2: 1, a1: (2 * (K * K - 1)) / a0, a2: (1 - K / Q + K * K) / a0 };
  return [shelf, hp];
}

function biquad(x: Float32Array, c: Biquad): Float64Array {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = c.b0 * xi + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = yi;
    y[i] = yi;
  }
  return y;
}

/** Sinal ponderado K ao quadrado, por canal (cada amostra = energia instantânea). */
function kSquared(ch: Float32Array, sr: number): Float64Array {
  const [s1, s2] = kWeightingCoefs(sr);
  const a = biquad(ch, s1);
  const b = biquad(Float32Array.from(a), s2);
  for (let i = 0; i < b.length; i++) b[i] *= b[i];
  return b;
}

/** Soma acumulada da energia K (todos os canais, peso 1): permite média de qualquer janela em O(1). */
export class KEnergy {
  readonly cum: Float64Array;
  readonly sr: number;
  readonly length: number;
  constructor(channels: Channels, sr: number) {
    this.sr = sr;
    this.length = channels[0].length;
    this.cum = new Float64Array(this.length + 1);
    const sq = channels.map((c) => kSquared(c, sr));
    let acc = 0;
    for (let i = 0; i < this.length; i++) {
      let e = 0;
      for (const s of sq) e += s[i];
      acc += e;
      this.cum[i + 1] = acc;
    }
  }
  /** Energia média (soma dos canais) entre as amostras [a, b). */
  mean(a: number, b: number): number {
    a = Math.max(0, Math.min(this.length, a));
    b = Math.max(a, Math.min(this.length, b));
    return b > a ? (this.cum[b] - this.cum[a]) / (b - a) : 0;
  }
}

export const energyToLufs = (z: number): number => (z > 0 ? -0.691 + 10 * Math.log10(z) : -Infinity);

/** Energias dos blocos de 400 ms (passo de 100 ms). */
export function blockEnergies(k: KEnergy): Float64Array {
  const len = Math.round(0.4 * k.sr), hop = Math.round(0.1 * k.sr);
  if (k.length < len) return Float64Array.of(k.mean(0, k.length));
  const n = Math.floor((k.length - len) / hop) + 1;
  const out = new Float64Array(n);
  for (let j = 0; j < n; j++) out[j] = k.mean(j * hop, j * hop + len);
  return out;
}

/** Loudness integrada com porta (gating) de dois estágios, a partir das energias de bloco. */
export function gatedLoudness(blocks: ArrayLike<number>): number {
  const absZ = Math.pow(10, (-70 + 0.691) / 10);
  let sum = 0, n = 0;
  for (let i = 0; i < blocks.length; i++) if (blocks[i] > absZ) { sum += blocks[i]; n++; }
  if (!n) return -Infinity;
  const relZ = (sum / n) * Math.pow(10, -10 / 10);
  const gate = Math.max(absZ, relZ);
  sum = 0; n = 0;
  for (let i = 0; i < blocks.length; i++) if (blocks[i] > gate) { sum += blocks[i]; n++; }
  return n ? energyToLufs(sum / n) : -Infinity;
}

/** Loudness integrada (LUFS) de um sinal mono/estéreo. */
export function integratedLoudness(channels: Channels, sr: number): number {
  return gatedLoudness(blockEnergies(new KEnergy(channels, sr)));
}

/** Loudness de curto prazo (janela de 3 s) a cada `hop` segundos. */
export function shortTermSeries(k: KEnergy, hop = 0.5): Float64Array {
  const len = Math.round(3 * k.sr), h = Math.round(hop * k.sr);
  const n = Math.max(1, Math.floor((k.length - len) / h) + 1);
  const out = new Float64Array(n);
  for (let j = 0; j < n; j++) out[j] = energyToLufs(k.mean(j * h, j * h + len));
  return out;
}

// ---------- pico verdadeiro ----------

const OS = 4;
const TAPS_PER_PHASE = 12;
/** FIR de interpolação 4× (sinc com janela de Hann), separado em 4 fases de 12 taps. */
const PHASES: Float64Array[] = (() => {
  const total = OS * TAPS_PER_PHASE;
  const h = new Float64Array(total);
  const mid = (total - 1) / 2;
  for (let i = 0; i < total; i++) {
    const x = (i - mid) / OS;
    const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / total);
    h[i] = sinc * w;
  }
  const out: Float64Array[] = [];
  for (let p = 0; p < OS; p++) {
    const ph = new Float64Array(TAPS_PER_PHASE);
    let s = 0;
    for (let k = 0; k < TAPS_PER_PHASE; k++) { ph[k] = h[k * OS + p]; s += ph[k]; }
    for (let k = 0; k < TAPS_PER_PHASE; k++) ph[k] /= s; // ganho DC 1 por fase
    out.push(ph);
  }
  return out;
})();

/** Pico verdadeiro por amostra (máximo das 4 sub-amostras interpoladas em torno dela), valor absoluto. */
export function truePeakEnvelope(x: Float32Array): Float32Array {
  const out = new Float32Array(x.length);
  const half = TAPS_PER_PHASE / 2;
  for (let n = 0; n < x.length; n++) {
    let m = Math.abs(x[n]);
    for (let p = 0; p < OS; p++) {
      const ph = PHASES[p];
      let s = 0;
      for (let k = 0; k < TAPS_PER_PHASE; k++) {
        const idx = n - half + 1 + k;
        if (idx >= 0 && idx < x.length) s += ph[k] * x[idx];
      }
      const a = Math.abs(s);
      if (a > m) m = a;
    }
    out[n] = m;
  }
  return out;
}

/** Pico verdadeiro (dBTP) do sinal. */
export function truePeak(channels: Channels): number {
  let m = 0;
  for (const c of channels) {
    const e = truePeakEnvelope(c);
    for (let i = 0; i < e.length; i++) if (e[i] > m) m = e[i];
  }
  return gainToDb(m);
}

/** Pico de amostra (dBFS). */
export function samplePeak(channels: Channels): number {
  let m = 0;
  for (const c of channels) for (let i = 0; i < c.length; i++) m = Math.max(m, Math.abs(c[i]));
  return gainToDb(m);
}

/**
 * Limitador de pico verdadeiro com antecipação, in-place. Ligado entre canais (a imagem estéreo não "anda").
 * Ganho: mínimo deslizante à frente (lookahead), soltura exponencial e média móvel do tamanho da
 * antecipação — a redução já chegou ao alvo quando o pico passa, sem distorção de clip.
 */
export function limitTruePeak(channels: Channels, sr: number, ceilingDb = -1, lookahead = 0.005, release = 0.08): void {
  const ceil = dbToGain(ceilingDb);
  const n = channels[0].length;
  const need = new Float32Array(n).fill(1);
  for (const c of channels) {
    const e = truePeakEnvelope(c);
    for (let i = 0; i < n; i++) if (e[i] > ceil) need[i] = Math.min(need[i], ceil / e[i]);
  }
  const L = Math.max(1, Math.round(lookahead * sr));
  // Mínimo deslizante à frente: gr[i] = min(need[i..i+L]) (deque monotônica).
  const gr = new Float32Array(n);
  const dq = new Int32Array(n + L + 1);
  let head = 0, tail = 0;
  let j = 0;
  for (let i = 0; i < n; i++) {
    while (j < n && j <= i + L) {
      while (tail > head && need[dq[tail - 1]] >= need[j]) tail--;
      dq[tail++] = j++;
    }
    while (dq[head] < i) head++;
    gr[i] = need[dq[head]];
  }
  // Soltura: o ganho só volta a subir devagar.
  const rel = 1 - Math.exp(-1 / (release * sr));
  let g = 1;
  for (let i = 0; i < n; i++) {
    g = Math.min(gr[i], g + (1 - g) * rel);
    gr[i] = g;
  }
  // Média móvel de L+1 amostras (para trás): suaviza o ataque e ainda garante ganho ≤ alvo no pico.
  let acc = 0;
  const win = L + 1;
  for (let i = 0; i < n; i++) {
    acc += gr[i];
    if (i >= win) acc -= gr[i - win];
    const avg = acc / Math.min(win, i + 1);
    for (const c of channels) c[i] *= avg;
  }
}

/**
 * Normaliza para `target` LUFS e limita em `ceilingDb` dBTP. Como o limitador tira um pouco de
 * loudness, mede de novo e corrige (até 3 passadas). Retorna as medidas finais.
 */
export function normalizeLoudness(
  channels: Channels,
  sr: number,
  target = -14,
  ceilingDb = -1,
): { before: number; after: number; truePeak: number; gainDb: number } {
  const before = integratedLoudness(channels, sr);
  if (!isFinite(before)) return { before, after: before, truePeak: truePeak(channels), gainDb: 0 };
  const original = channels.map((c) => Float32Array.from(c));
  let gainDb = target - before;
  let after = before;
  let tp = 0;
  // Margem interna: o FIR de medição e o encoder (AAC) podem passar alguns centésimos do alvo.
  let ceil = ceilingDb - 0.1;
  for (let pass = 0; pass < 4; pass++) {
    const g = dbToGain(gainDb);
    channels.forEach((c, ci) => { const o = original[ci]; for (let i = 0; i < c.length; i++) c[i] = o[i] * g; });
    limitTruePeak(channels, sr, ceil);
    after = integratedLoudness(channels, sr);
    tp = truePeak(channels);
    if (tp > ceilingDb) ceil -= tp - ceilingDb + 0.05;
    const err = target - after;
    if (Math.abs(err) < 0.1 && tp <= ceilingDb) break;
    gainDb += err;
  }
  return { before, after, truePeak: tp, gainDb };
}
