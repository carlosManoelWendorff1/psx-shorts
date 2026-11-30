/**
 * Ambiente sonoro procedural (camada contínua por baixo de tudo), em estéreo.
 *
 * Biomas:
 *  - jungle: dia = cigarras em frases, pássaros (inhambu, cricrió, trinados, pombas, araras, tucano),
 *            noite = grilos, sapos (pererecas e "sapo-ferreiro"), mãe-da-lua; bugios ao longe; vento na copa.
 *  - town:   noite = grilos esparsos, cachorro latindo longe, brisa; dia = pardais.
 *  - field:  vento de campo aberto em rajadas (assobio), capim, corvos; grilos à noite.
 *  - sea:    ondas quebrando na praia (mais forte com a câmera perto da linha d'água), gaivotas de dia,
 *            madeira rangendo perto de navios, grilos à noite nas palmeiras, brisa.
 * Extras em qualquer bioma: chuva fina (`rain`) e rio (`river`, estimado pela posição da câmera).
 *
 * Tudo é dirigido por "controles" amostrados a 100 Hz a partir da timeline (noite, bioma, chuva, rio, volume),
 * então o ambiente acompanha os beats e o resultado é determinístico.
 */
import type { AmbienceBed, CamKey, Episode, Range, Target } from '../episodes/schema';
import { planOf } from './cues';
import { IslandShape } from '../engine/env/islandShape';
import { Rng } from '../engine/rng';
import { clamp, sampleRange, type Timeline } from '../engine/timeline';
import { BandState, buf, highpass, lowpass, mixPan, normalize, SR, stereo, TAU, type Buf, type Stereo } from './dsp';

const CTRL_HZ = 100;
const CTRL_STEP = SR / CTRL_HZ;

export interface AmbienceControls {
  /** Peso de cada bioma 0..1 (com crossfade). */
  jungle: Float32Array;
  town: Float32Array;
  field: Float32Array;
  sea: Float32Array;
  /** Perto da arrebentação (câmera perto da linha d'água), 0..1. */
  surf: Float32Array;
  /** Perto de um navio (madeira rangendo), 0..1. */
  ship: Float32Array;
  night: Float32Array;
  rain: Float32Array;
  river: Float32Array;
  level: Float32Array;
}

// ---------- posição aproximada da câmera (para o rio e planos aéreos) ----------

type XYZ = [number, number, number];

function entityPoint(ep: Episode, tl: Timeline, name: string, t: number): XYZ | null {
  const [id, sub] = name.split('.');
  const e = ep.entities.find((x) => x.id === id);
  if (!e) return null;
  switch (e.kind) {
    case 'ship':
    case 'boat':
    case 'fort':
    case 'campfire':
    case 'portal':
    case 'circle':
    case 'vehicle':
      return [...e.pos];
    case 'squad': {
      const plan = planOf(tl, e.id, e.members.length, e.defaultHidden);
      const { beat, k } = tl.at(t);
      let x = e.pos[0], z = e.pos[2];
      for (let i = 0; i < beat.index; i++) { x += plan[i].move[0]; z += plan[i].move[1]; }
      return [x + plan[beat.index].move[0] * k, 0, z + plan[beat.index].move[1] * k];
    }
    case 'army': {
      const m = sub?.match(/^u(\d+)/);
      const s = e.spots?.[m ? Number(m[1]) : 0];
      return s ? [s[0], 0, s[1]] : [...e.front];
    }
    case 'traps':
      return [e.spots[0][0], 0, e.spots[0][1]];
    case 'palisade':
      return [e.center[0], 0, e.center[1]];
    case 'town':
      return [e.center[0], 0, e.center[1]];
    case 'camp': {
      const n = Math.max(1, e.tents.length);
      return [e.tents.reduce((s, v) => s + v[0], 0) / n, 0, e.tents.reduce((s, v) => s + v[1], 0) / n];
    }
    case 'fauna': {
      const sp = e.species.find((s) => s.type === sub) ?? e.species[0];
      return sp ? [(sp.area[0] + sp.area[1]) / 2, 0, (sp.area[2] + sp.area[3]) / 2] : null;
    }
    default:
      return null;
  }
}

function targetPoint(ep: Episode, tl: Timeline, tg: Target, t: number): XYZ | null {
  return typeof tg === 'string' ? entityPoint(ep, tl, tg, t) : [...tg];
}

function camPoint(ep: Episode, tl: Timeline, k: CamKey, t: number): XYZ | null {
  if (k.orbit) {
    const look = targetPoint(ep, tl, k.look, t);
    if (!look) return null;
    const a = (k.orbit.yaw * Math.PI) / 180;
    return [look[0] + Math.sin(a) * k.orbit.dist, look[1] + k.orbit.height, look[2] + Math.cos(a) * k.orbit.dist];
  }
  return k.pos ? targetPoint(ep, tl, k.pos, t) : null;
}

/** Posição aproximada da câmera no instante t (interpola as chaves do beat). */
export function cameraPoint(ep: Episode, tl: Timeline, t: number): XYZ | null {
  const { beat, k } = tl.at(t);
  const a = camPoint(ep, tl, beat.camera.from, t);
  const b = beat.camera.to ? camPoint(ep, tl, beat.camera.to, t) : a;
  if (!a || !b) return a ?? b;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

// ---------- controles ----------

export function defaultBed(ep: Episode): AmbienceBed {
  if (ep.audio.ambience) return ep.audio.ambience;
  if (ep.world.island) return 'sea';
  if (ep.world.trees?.style === 'jungle') return 'jungle';
  if (ep.entities.some((e) => e.kind === 'town')) return 'town';
  return 'field';
}

/** Valor que herda entre beats (igual a `env`), para os campos de `beat.ambience`. */
function carryAmb(tl: Timeline, t: number, key: 'rain' | 'level', fallback: number): number {
  const { beat, k } = tl.at(t);
  const own = beat.ambience?.[key] as Range | undefined;
  if (own !== undefined) return sampleRange(own, k);
  for (let i = beat.index - 1; i >= 0; i--) {
    const v = tl.beats[i].ambience?.[key] as Range | undefined;
    if (v !== undefined) return sampleRange(v, 1);
  }
  return fallback;
}

function bedAt(tl: Timeline, t: number, fallback: AmbienceBed): AmbienceBed {
  const { beat } = tl.at(t);
  for (let i = beat.index; i >= 0; i--) {
    const v = tl.beats[i].ambience?.bed;
    if (v) return v;
  }
  return fallback;
}

/** Amostra os controles do ambiente a 100 Hz, com suavização (nada muda de repente num corte). */
export function ambienceControls(ep: Episode, tl: Timeline, samples: number): AmbienceControls {
  const n = Math.ceil(samples / CTRL_STEP) + 2;
  const c: AmbienceControls = {
    jungle: new Float32Array(n), town: new Float32Array(n), field: new Float32Array(n),
    sea: new Float32Array(n), surf: new Float32Array(n), ship: new Float32Array(n),
    night: new Float32Array(n), rain: new Float32Array(n), river: new Float32Array(n), level: new Float32Array(n),
  };
  const bed0 = defaultBed(ep);
  const river = ep.world.river;
  const smooth = { jungle: 0, town: 0, field: 0, sea: 0, surf: 0, ship: 0, rain: 0, river: 0, level: 0 };
  const island = ep.world.island ? new IslandShape(ep.world.island, ep.world.seed) : null;
  const ships = ep.entities.flatMap((e) => (e.kind === 'ship' ? [e.pos] : []));
  let first = true;
  for (let j = 0; j < n; j++) {
    const t = j / CTRL_HZ;
    const bed = bedAt(tl, t, bed0);
    const { beat, k } = tl.at(t);
    // Rio: o beat pode forçar; senão, distância da câmera até a margem.
    let riv = 0;
    const cam = cameraPoint(ep, tl, t);
    if (beat.ambience?.river !== undefined) riv = sampleRange(beat.ambience.river, k);
    else if (river && cam) riv = clamp(1 - (Math.abs(cam[2] - river.z) - river.width / 2) / 35, 0, 1);
    // Plano aéreo (mapa tático): o ambiente fica mais distante.
    const air = cam ? clamp((cam[1] - 18) / 30, 0, 0.6) : 0;
    const target = {
      jungle: bed === 'jungle' ? 1 : 0,
      town: bed === 'town' ? 1 : 0,
      field: bed === 'field' ? 1 : 0,
      sea: bed === 'sea' ? 1 : 0,
      // Arrebentação: forte na praia, some longe da linha d'água (sem ilha: estimativa fixa).
      surf: cam ? (island ? clamp(1 - (Math.abs(island.inland(cam[0], cam[2])) - 12) / 110, 0.2, 1) : 0.6) * (1 - air * 0.5) : 0.5,
      ship: cam && ships.length ? clamp(1 - (Math.min(...ships.map((p) => Math.hypot(cam[0] - p[0], cam[2] - p[2]))) - 25) / 70, 0, 1) : 0,
      rain: clamp(carryAmb(tl, t, 'rain', ep.audio.rain), 0, 1),
      river: riv * (1 - air * 0.5),
      level: Math.max(0, carryAmb(tl, t, 'level', 1)) * (1 - air),
    };
    const a = first ? 1 : 1 - Math.exp(-1 / (CTRL_HZ * 0.7)); // ~0,7 s de transição
    first = false;
    for (const key of Object.keys(smooth) as (keyof typeof smooth)[]) smooth[key] += a * (target[key] - smooth[key]);
    c.jungle[j] = smooth.jungle;
    c.town[j] = smooth.town;
    c.field[j] = smooth.field;
    c.sea[j] = smooth.sea;
    c.surf[j] = smooth.surf;
    c.ship[j] = smooth.ship;
    c.rain[j] = smooth.rain;
    c.river[j] = smooth.river;
    c.level[j] = smooth.level;
    c.night[j] = clamp(tl.env('night', t, 0), 0, 1);
  }
  return c;
}

// ---------- vozes da fauna (eventos) ----------

const env = (t: number, a: number, r: number, len: number) => Math.min(1, t / a) * Math.min(1, Math.max(0, (len - t) / r));

/** Inhambu: assobios puros, longos, descendo de leve (2–4 notas subindo de tom). */
function tinamou(rng: Rng): Buf {
  const notes = 2 + rng.int(3);
  const base = rng.range(900, 1300);
  const len = notes * 0.75;
  const b = buf(len);
  for (let n = 0; n < notes; n++) {
    const o = Math.floor(n * 0.75 * SR), f0 = base * (1 + n * 0.06);
    let ph = 0;
    for (let i = 0; i < 0.55 * SR; i++) {
      const t = i / SR;
      ph += (TAU * f0 * (1 - 0.12 * t)) / SR;
      b[o + i] += (Math.sin(ph) + 0.08 * Math.sin(2 * ph)) * env(t, 0.06, 0.25, 0.55);
    }
  }
  return b;
}

/** Cricrió (Lipaugus): "pi-pi-iô" — o grito mais típico da Amazônia. */
function piha(rng: Rng): Buf {
  const b = buf(1.1);
  const f = rng.range(0.9, 1.1);
  let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    let fr = 0, a = 0;
    if (t < 0.12) { fr = 1500 + 1500 * (t / 0.12); a = env(t, 0.01, 0.03, 0.12); }
    else if (t > 0.2 && t < 0.32) { const u = t - 0.2; fr = 1500 + 1600 * (u / 0.12); a = env(u, 0.01, 0.03, 0.12); }
    else if (t > 0.42) { const u = (t - 0.42) / 0.6; fr = 2200 + 1300 * Math.sin(Math.PI * Math.min(1, u * 1.3)) - 400 * u; a = env(t - 0.42, 0.04, 0.2, 0.6); }
    ph += (TAU * fr * f) / SR;
    b[i] = Math.sin(ph) * a;
  }
  return b;
}

/** Trinado: notas curtíssimas e rápidas, cada uma com um "chirp" descendo. */
function trill(rng: Rng, fast = false): Buf {
  const n = 6 + rng.int(14);
  const rate = fast ? rng.range(16, 22) : rng.range(9, 15);
  const f0 = rng.range(3000, 5200);
  const b = buf(n / rate + 0.1);
  for (let k = 0; k < n; k++) {
    const o = Math.floor((k / rate) * SR);
    let ph = 0;
    const amp = 0.6 + 0.4 * Math.sin((Math.PI * k) / n);
    for (let i = 0; i < 0.035 * SR && o + i < b.length; i++) {
      const t = i / SR;
      ph += (TAU * f0 * (1.15 - 6 * t)) / SR;
      b[o + i] += Math.sin(ph) * env(t, 0.003, 0.015, 0.035) * amp;
    }
  }
  return b;
}

/** Pomba (juriti): três "uuu" graves e suaves. */
function dove(rng: Rng): Buf {
  const f0 = rng.range(480, 600);
  const b = buf(2.2);
  [0, 0.55, 1.3].forEach((at, k) => {
    const o = Math.floor(at * SR), len = k === 2 ? 0.7 : 0.4;
    let ph = 0;
    for (let i = 0; i < len * SR; i++) {
      const t = i / SR;
      ph += (TAU * f0 * (1 + 0.04 * Math.sin((Math.PI * t) / len))) / SR;
      b[o + i] += (Math.sin(ph) + 0.25 * Math.sin(2 * ph)) * env(t, 0.08, 0.2, len) * 0.8;
    }
  });
  return b;
}

/** Arara: grito áspero (fonte "serrilhada" com jitter + formantes de 1,4 e 2,8 kHz), 1–3 gritos. */
function macaw(rng: Rng): Buf {
  const calls = 1 + rng.int(3);
  const b = buf(calls * 0.55 + 0.2);
  for (let c = 0; c < calls; c++) {
    const o = Math.floor(c * rng.range(0.45, 0.6) * SR);
    const len = rng.range(0.22, 0.42);
    const f0 = rng.range(550, 850);
    let ph = 0;
    for (let i = 0; i < len * SR && o + i < b.length; i++) {
      const t = i / SR;
      ph += (f0 * (1 + 0.15 * Math.sin((Math.PI * t) / len) + (rng.next() - 0.5) * 0.25)) / SR;
      const saw = 2 * (ph - Math.floor(ph)) - 1;
      b[o + i] += (saw + (rng.next() * 2 - 1) * 0.5) * env(t, 0.015, 0.08, len);
    }
  }
  const f1 = Float32Array.from(b), f2 = Float32Array.from(b);
  const out = buf(b.length / SR);
  const A = new BandState(1400, 3), B = new BandState(2800, 4);
  for (let i = 0; i < out.length; i++) out[i] = A.step(f1[i]) * 1.2 + B.step(f2[i]);
  return out;
}

/** Tucano: coaxar em pulsos ("rrék rrék"). */
function toucan(rng: Rng): Buf {
  const b = buf(1.6);
  const calls = 2 + rng.int(3);
  const f0 = rng.range(700, 1000);
  for (let c = 0; c < calls; c++) {
    const o = Math.floor(c * 0.45 * SR);
    for (let i = 0; i < 0.25 * SR && o + i < b.length; i++) {
      const t = i / SR;
      const pulse = Math.pow(Math.max(0, Math.sin(TAU * 32 * t)), 3);
      b[o + i] += (Math.sin(TAU * f0 * t) + 0.5 * Math.sin(TAU * f0 * 2.1 * t)) * pulse * env(t, 0.02, 0.06, 0.25);
    }
  }
  return b;
}

/** Bugios ao longe: rugido grave e áspero de vários machos se sobrepondo (3–5 s), com formantes. */
function howler(rng: Rng): Buf {
  const len = rng.range(3, 5);
  const b = buf(len);
  for (let v = 0; v < 3; v++) {
    const f0 = rng.range(95, 150), start = rng.range(0, 0.8), dur = len - start - rng.range(0, 0.6);
    let ph = 0;
    for (let i = Math.floor(start * SR); i < (start + dur) * SR && i < b.length; i++) {
      const t = i / SR - start;
      const swell = Math.pow(Math.max(0, Math.sin((Math.PI * t) / dur)), 0.7) * (0.7 + 0.3 * Math.sin(TAU * 0.9 * t + v));
      ph += (f0 * (1 + 0.25 * Math.sin((Math.PI * t) / dur) + 0.02 * Math.sin(TAU * 6 * t))) / SR;
      const saw = 2 * (ph - Math.floor(ph)) - 1;
      const rough = 0.7 + 0.3 * Math.sin(TAU * 27 * t);
      b[i] += (saw * rough + (rng.next() * 2 - 1) * 0.3) * swell;
    }
  }
  const A = Float32Array.from(b), B = Float32Array.from(b);
  const fa = new BandState(520, 2.5), fb = new BandState(950, 3);
  for (let i = 0; i < b.length; i++) b[i] = fa.step(A[i]) + fb.step(B[i]) * 0.7;
  return lowpass(b, 1100);
}

/** Perereca: trem de pulsos tonais (2–3 kHz). */
function treeFrog(rng: Rng): Buf {
  const len = rng.range(0.25, 0.7);
  const f0 = rng.range(1900, 3100), rate = rng.range(35, 60);
  const b = buf(len);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const p = Math.pow(Math.max(0, Math.sin(TAU * rate * t)), 4);
    b[i] = (Math.sin(TAU * f0 * t) + 0.3 * Math.sin(TAU * f0 * 2 * t)) * p * env(t, 0.02, 0.05, len);
  }
  return b;
}

/** Sapo-ferreiro: "plim" metálico curto, como martelo em bigorna. */
function bonkFrog(rng: Rng): Buf {
  const f0 = rng.range(420, 720);
  const b = buf(0.12);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = (Math.sin(TAU * f0 * (1 - 1.5 * t) * t) + 0.35 * Math.sin(TAU * f0 * 2.7 * t)) * Math.exp(-t * 38) + (t < 0.002 ? (rng.next() - 0.5) * 0.8 : 0);
  }
  return b;
}

/** Mãe-da-lua (urutau): lamento descendente de 4–5 notas. */
function potoo(rng: Rng): Buf {
  const notes = 4 + rng.int(2);
  const b = buf(notes * 0.75);
  let f = rng.range(850, 1000);
  for (let n = 0; n < notes; n++) {
    const o = Math.floor(n * 0.72 * SR), len = n === 0 ? 0.65 : 0.5;
    let ph = 0;
    for (let i = 0; i < len * SR && o + i < b.length; i++) {
      const t = i / SR;
      ph += (TAU * f * (1 - 0.08 * t / len)) / SR;
      b[o + i] += (Math.sin(ph) + 0.15 * Math.sin(2 * ph)) * env(t, 0.05, 0.25, len) * (1 - n * 0.1);
    }
    f *= 0.9;
  }
  return b;
}

/** Cachorro latindo longe: 2–3 latidos (harmônicos + ruído com formante). */
function dog(rng: Rng): Buf {
  const barks = 2 + rng.int(2);
  const b = buf(barks * 0.4 + 0.2);
  for (let k = 0; k < barks; k++) {
    const o = Math.floor(k * rng.range(0.28, 0.4) * SR), f0 = rng.range(380, 560), len = 0.14;
    for (let i = 0; i < len * SR && o + i < b.length; i++) {
      const t = i / SR;
      let s = 0;
      for (let h = 1; h <= 6; h++) s += Math.sin(TAU * f0 * h * (1 - t) * t * 6) / h;
      b[o + i] += (s * 0.6 + (rng.next() * 2 - 1) * 0.4) * env(t, 0.008, 0.08, len);
    }
  }
  const A = new BandState(1000, 1.5);
  for (let i = 0; i < b.length; i++) b[i] = A.step(b[i]);
  return b;
}

/** Corvo: "cráu" nasal (serra + formante), 2–3 vezes. */
function crow(rng: Rng): Buf {
  const caws = 2 + rng.int(2);
  const b = buf(caws * 0.5 + 0.2);
  for (let k = 0; k < caws; k++) {
    const o = Math.floor(k * 0.45 * SR), f0 = rng.range(420, 560), len = 0.3;
    let ph = 0;
    for (let i = 0; i < len * SR && o + i < b.length; i++) {
      const t = i / SR;
      ph += (f0 * (1 - 0.3 * t)) / SR;
      b[o + i] += (2 * (ph - Math.floor(ph)) - 1 + (rng.next() - 0.5) * 0.4) * env(t, 0.02, 0.12, len);
    }
  }
  const A = new BandState(1250, 2.5);
  for (let i = 0; i < b.length; i++) b[i] = A.step(b[i]);
  return b;
}

/** Bolha d'água (rio): seno com frequência subindo depressa (o "blup"). */
function bubble(rng: Rng): Buf {
  const len = rng.range(0.02, 0.06), f0 = rng.range(250, 1100);
  const b = buf(len);
  let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    ph += (TAU * f0 * (1 + 12 * t)) / SR;
    b[i] = Math.sin(ph) * Math.exp(-t / (len * 0.35));
  }
  return b;
}

/** Pingo em folha (chuva). */
function drip(rng: Rng): Buf {
  const f0 = rng.range(2500, 6000);
  const b = buf(0.03);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = (Math.sin(TAU * f0 * t) * 0.7 + (rng.next() - 0.5) * 0.6) * Math.exp(-t * 220);
  }
  return b;
}

/** Gaivota: "kiá" agudo com glissando e aspereza, 1–4 gritos. */
function gull(rng: Rng): Buf {
  const calls = 1 + rng.int(4);
  const b = buf(calls * 0.42 + 0.3);
  for (let c = 0; c < calls; c++) {
    const o = Math.floor(c * rng.range(0.3, 0.45) * SR), len = rng.range(0.22, 0.38), f0 = rng.range(1300, 1700);
    let ph = 0;
    for (let i = 0; i < len * SR && o + i < b.length; i++) {
      const t = i / SR, u = t / len;
      ph += (f0 * (1 + 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.4)) - 0.25 * u) * (1 + (rng.next() - 0.5) * 0.04)) / SR;
      const saw = 2 * (ph - Math.floor(ph)) - 1;
      b[o + i] += (Math.sin(TAU * ph) * 0.6 + saw * 0.35) * env(t, 0.02, 0.1, len);
    }
  }
  const A = new BandState(2600, 1.6);
  for (let i = 0; i < b.length; i++) b[i] = A.step(b[i]);
  return b;
}

/** Madeira de navio rangendo: atrito em pulsos irregulares (casco, mastros, cabos). */
function creak(rng: Rng): Buf {
  const len = rng.range(0.5, 1.3);
  const b = buf(len);
  let t0 = 0;
  const f = rng.range(70, 160);
  while (t0 < len) {
    const per = 1 / (f * (1 + 0.6 * Math.sin((Math.PI * t0) / len)));
    const at = Math.floor(t0 * SR);
    for (let i = 0; i < 0.004 * SR && at + i < b.length; i++) b[at + i] += (rng.next() * 2 - 1) * Math.exp(-i / (0.0012 * SR));
    t0 += per * (0.85 + rng.next() * 0.3);
  }
  for (let i = 0; i < b.length; i++) b[i] *= env(i / SR, 0.08, 0.2, len);
  const A = new BandState(rng.range(450, 900), 2.2);
  for (let i = 0; i < b.length; i++) b[i] = A.step(b[i]);
  return b;
}

// ---------- montagem ----------

interface EventKind {
  /** Eventos por segundo (no peso máximo). */
  rate: number;
  /** Peso no instante (bioma × dia/noite × presença da espécie). */
  weight: (j: number) => number;
  make: (rng: Rng) => Buf;
  gain: number;
  /** 0 = perto, 1 = longe (mais grave e mais baixo). */
  dist: [number, number];
}

/** Gera o ambiente inteiro (estéreo) para `samples` amostras. */
export function ambience(ep: Episode, tl: Timeline, samples: number, seed = 1): Stereo {
  const c = ambienceControls(ep, tl, samples);
  const out = stereo(samples);
  const [L, R] = out;
  const rng = new Rng(seed * 7919 + 17);
  const fauna = new Set<string>(ep.entities.flatMap((e) => (e.kind === 'fauna' ? e.species.map((s) => s.type) : [])));
  const ci = (i: number) => Math.min(c.night.length - 1, Math.floor(i / CTRL_STEP));
  const day = (j: number) => 1 - c.night[j];

  // --- camadas contínuas ---
  // Cigarras: 3 vozes, cada uma "canta" em frases (crescendo e some), com batimento rápido.
  const cicadas = [
    { f: 4300, q: 7, am: 96, pan: -0.6 },
    { f: 5600, q: 8, am: 132, pan: 0.55 },
    { f: 7100, q: 9, am: 171, pan: 0.05 },
  ].map((v, k) => {
    const phrases: [number, number][] = [];
    let t = rng.range(0, 6);
    while (t < samples / SR) {
      const d = rng.range(5, 13);
      phrases.push([t, t + d]);
      t += d + rng.range(3, 12);
    }
    const lg = Math.cos(((v.pan + 1) * Math.PI) / 4) * Math.SQRT2, rg = Math.sin(((v.pan + 1) * Math.PI) / 4) * Math.SQRT2;
    return { ...v, bp: new BandState(v.f, v.q), phrases, p: 0, lg, rg, seed: k };
  });
  // Grilos: senos em chirps de 3–4 pulsos.
  const crickets = Array.from({ length: 6 }, (_, k) => ({
    f: rng.range(3900, 5300), period: rng.range(0.38, 0.85), pulses: 3 + rng.int(2), off: rng.range(0, 1),
    pan: -0.8 + (1.6 * k) / 5, gain: rng.range(0.5, 1),
  }));
  const washBp: [BandState, BandState] = [new BandState(7200, 3), new BandState(7600, 3)];
  const windBp: [BandState, BandState] = [new BandState(400, 1.3), new BandState(420, 1.3)];
  const riverBp: [BandState, BandState] = [new BandState(1100, 0.9), new BandState(1300, 0.9)];
  // Mar: cada onda tem seu período; gerador próprio para não mudar o som dos outros biomas.
  const srng = new Rng(seed * 4241 + 3);
  const surf = { start: 0, period: srng.range(6, 9.5), lo: 0, lo2: 0, hiL: 0, hiR: 0, size: srng.range(0.7, 1) };
  const st = { aL: 0, aL2: 0, aR: 0, aR2: 0, rvL: 0, rvR: 0, rnL: 0, rnR: 0, gust: 0.5, gustT: 0.5, babble: 0.5, babbleT: 0.5 };
  const nz = () => rng.next() * 2 - 1;

  for (let i = 0; i < samples; i++) {
    const j = ci(i);
    const t = i / SR;
    const jw = c.jungle[j], tw = c.town[j], fw = c.field[j], nt = c.night[j], dy = 1 - nt, lv = c.level[j];
    if (lv <= 0.0005 && c.rain[j] < 0.001 && c.river[j] < 0.001) continue;
    if (i % 4800 === 0) { st.gustT = 0.25 + rng.next() * 0.75; st.babbleT = 0.4 + rng.next() * 0.6; }
    st.gust += 0.00003 * (st.gustT - st.gust);
    st.babble += 0.0002 * (st.babbleT - st.babble);
    const nL = nz(), nR = nz();

    // Ar / vento na copa: ruído grave-médio descorrelacionado (estéreo largo).
    st.aL += 0.05 * (nL - st.aL); st.aL2 += 0.05 * (st.aL - st.aL2);
    st.aR += 0.05 * (nR - st.aR); st.aR2 += 0.05 * (st.aR - st.aR2);
    const sw = c.sea[j];
    const airG = (0.5 * jw + 0.4 * tw + 0.35 * fw + 0.3 * sw) * (0.6 + 0.6 * st.gust);
    let l = st.aL2 * airG * 2.2, r = st.aR2 * airG * 2.2;

    // Vento de campo aberto: faixa que varre 250–900 Hz com as rajadas.
    if (fw > 0.001) {
      if (i % 64 === 0) { const f = 250 + 650 * st.gust; windBp[0].set(f, 1.3); windBp[1].set(f * 1.06, 1.3); }
      const g = fw * st.gust * st.gust * 1.6;
      l += windBp[0].step(nL) * g; r += windBp[1].step(nR) * g;
      // Capim nas rajadas: farfalhar na faixa média (ruído branco puro aqui virava chiado depois da normalização).
      l += (st.aL - st.aL2) * fw * st.gust * st.gust * 0.25; r += (st.aR - st.aR2) * fw * st.gust * st.gust * 0.25;
    }

    // Cigarras (selva, de dia).
    const cw = jw * dy;
    if (cw > 0.001)
      for (const v of cicadas) {
        let e = 0;
        while (v.p < v.phrases.length && v.phrases[v.p][1] <= t) v.p++;
        const ph = v.phrases[v.p];
        if (ph && t >= ph[0]) { const [a, b] = ph, u = t - a; e = Math.min(1, u / 1.5) * Math.min(1, (b - t) / 2) * (0.7 + 0.3 * (u / (b - a))); }
        const x = v.bp.step(nz());
        if (e <= 0) continue;
        const am = Math.pow(0.5 + 0.5 * Math.sin(TAU * v.am * t), 3);
        const s = x * am * e * cw * 0.9;
        l += s * v.lg; r += s * v.rg;
      }

    // Insetos noturnos: grilos + "chiado" agudo de esperanças.
    const iw = nt * (1 * jw + 0.5 * tw + 0.45 * fw + 0.5 * sw);
    if (iw > 0.001) {
      for (const k of crickets) {
        const local = (t + k.off) % k.period;
        const pi = Math.floor(local / 0.024);
        if (pi >= k.pulses) continue;
        const u = (local % 0.024) / 0.014;
        if (u >= 1) continue;
        const s = Math.sin(TAU * k.f * t) * Math.sin(Math.PI * u) ** 2 * k.gain * iw * 0.24;
        l += s * (1 - k.pan) * 0.7; r += s * (1 + k.pan) * 0.7;
      }
      const trem = 0.55 + 0.45 * Math.sin(TAU * 29 * t);
      l += washBp[0].step(nL) * trem * iw * jw * 0.5; r += washBp[1].step(nR) * trem * iw * jw * 0.5;
    }

    // Ondas na praia: o mar cresce (ronco grave), quebra (estouro largo) e volta espumando (chiado).
    if (sw > 0.001) {
      if (t - surf.start > surf.period) { surf.start += surf.period; surf.period = srng.range(6, 9.5); surf.size = srng.range(0.65, 1); }
      const u = (t - surf.start) / surf.period;
      const crash = 0.5;
      const swell = u < crash ? Math.pow(u / crash, 2) : Math.exp(-(u - crash) * surf.period * 0.9);
      const wash = u < crash ? 0.12 : Math.min(1, (u - crash) * 25) * Math.exp(-(u - crash) * surf.period * 0.45);
      const sn = srng.next() * 2 - 1, sn2 = srng.next() * 2 - 1;
      surf.lo += 0.025 * (sn - surf.lo); surf.lo2 += 0.025 * (surf.lo - surf.lo2);
      surf.hiL += 0.5 * (sn - surf.hiL); surf.hiR += 0.5 * (sn2 - surf.hiR);
      const g = sw * c.surf[j] * surf.size;
      const rumble = surf.lo2 * 9 * (0.35 + swell) * g;
      l += rumble + (sn - surf.hiL) * wash * 0.55 * g;
      r += rumble + (sn2 - surf.hiR) * wash * 0.55 * g;
    }

    l *= lv; r *= lv;

    // Rio: correnteza grave + "conversa" da água.
    const rv = c.river[j];
    if (rv > 0.001) {
      st.rvL += 0.09 * (nL - st.rvL); st.rvR += 0.09 * (nR - st.rvR);
      const bab = 0.6 + 0.4 * st.babble;
      l += (st.rvL * 1.4 + riverBp[0].step(nR) * 0.25 * bab) * rv;
      r += (st.rvR * 1.4 + riverBp[1].step(nL) * 0.25 * bab) * rv;
    }
    // Chuva fina: chiado agudo (sem graves).
    const rn = c.rain[j];
    if (rn > 0.001) {
      st.rnL += 0.35 * (nL - st.rnL); st.rnR += 0.35 * (nR - st.rnR);
      l += (nL - st.rnL) * rn * 0.22; r += (nR - st.rnR) * rn * 0.22;
    }
    L[i] = l; R[i] = r;
  }

  // --- eventos (fauna, cachorro, bolhas, pingos) ---
  const has = (s: string) => (fauna.size ? fauna.has(s) : true);
  const kinds: EventKind[] = [
    // Selva de dia.
    { rate: 0.12, weight: (j) => c.jungle[j] * day(j), make: tinamou, gain: 0.35, dist: [0.3, 0.9] },
    { rate: 0.06, weight: (j) => c.jungle[j] * day(j), make: piha, gain: 0.5, dist: [0.2, 0.8] },
    { rate: 0.22, weight: (j) => c.jungle[j] * day(j), make: (r) => trill(r, r.next() < 0.5), gain: 0.22, dist: [0.1, 0.7] },
    { rate: 0.07, weight: (j) => c.jungle[j] * day(j), make: dove, gain: 0.3, dist: [0.3, 0.8] },
    { rate: has('arara') ? 0.09 : 0.02, weight: (j) => c.jungle[j] * day(j), make: macaw, gain: 0.4, dist: [0.2, 0.9] },
    { rate: 0.04, weight: (j) => c.jungle[j] * day(j), make: toucan, gain: 0.3, dist: [0.3, 0.8] },
    // Bugios ao longe (dia e noite, raros).
    { rate: has('macaco') ? 0.03 : 0.012, weight: (j) => c.jungle[j], make: howler, gain: 0.45, dist: [0.75, 1] },
    // Selva à noite.
    { rate: 1.6, weight: (j) => c.jungle[j] * c.night[j], make: treeFrog, gain: 0.2, dist: [0.2, 0.9] },
    { rate: 0.8, weight: (j) => c.jungle[j] * c.night[j], make: bonkFrog, gain: 0.22, dist: [0.2, 0.9] },
    { rate: 0.05, weight: (j) => c.jungle[j] * c.night[j], make: potoo, gain: 0.3, dist: [0.4, 0.8] },
    // Cidade.
    { rate: 0.05, weight: (j) => c.town[j] * c.night[j], make: dog, gain: 0.3, dist: [0.7, 1] },
    { rate: 0.3, weight: (j) => c.town[j] * day(j), make: (r) => trill(r, true), gain: 0.15, dist: [0.2, 0.6] },
    // Campo.
    { rate: 0.07, weight: (j) => c.field[j] * day(j), make: crow, gain: 0.3, dist: [0.5, 1] },
    // Água.
    { rate: 14, weight: (j) => c.river[j], make: bubble, gain: 0.06, dist: [0.1, 0.6] },
    { rate: 45, weight: (j) => c.rain[j], make: drip, gain: 0.05, dist: [0, 0.6] },
    // Mar.
    { rate: 0.16, weight: (j) => c.sea[j] * day(j), make: gull, gain: 0.3, dist: [0.2, 0.9] },
    { rate: 0.35, weight: (j) => c.sea[j] * c.ship[j], make: creak, gain: 0.32, dist: [0.1, 0.5] },
  ];
  const total = samples / SR;
  for (const k of kinds) {
    let t = rng.next() / k.rate;
    while (t < total) {
      const j = ci(Math.floor(t * SR));
      const isWater = k.make === bubble || k.make === drip;
      const w = k.weight(j) * (isWater ? 1 : c.level[j]);
      if (w > 0.02 && rng.next() < w) {
        const d = rng.range(k.dist[0], k.dist[1]);
        const b = k.make(rng);
        normalize(b);
        // Distância: mais longe = mais grave (ar absorve agudos) e mais baixo.
        lowpass(b, 12000 - 10500 * d);
        if (k.make !== howler && k.make !== bubble) highpass(b, 200);
        mixPan(out, b, t, k.gain * (1 - 0.75 * d) * Math.sqrt(w), rng.range(-0.85, 0.85));
      }
      t += -Math.log(1 - rng.next() * 0.999) / k.rate;
    }
  }
  return out;
}
