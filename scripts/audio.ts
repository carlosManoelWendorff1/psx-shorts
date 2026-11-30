/**
 * Monta a trilha completa do episódio (estéreo): narração + efeitos/foley + ambiente + música.
 *
 *  1. A voz é a referência: é levada a −20 LUFS (medidos só na fala, com porta) antes da cadeia de voz.
 *  2. Cada camada é colocada a uma distância fixa (em LU) abaixo da voz e ainda baixa ("ducking")
 *     enquanto há fala — efeitos sempre abaixo da voz (regra do CLAUDE.md).
 *  3. O mix é normalizado para −14 LUFS integrados (EBU R128) com limitador de pico verdadeiro em −1 dBTP.
 *
 * Saída: public/generated/<id>/mix.wav (48 kHz, 16 bits, estéreo).
 *
 *   npm run audio -- <episodio>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ambience, defaultBed } from '../src/audio/ambience';
import { buildCues, buildLoops, marchLevel, type CueSound } from '../src/audio/cues';
import { shipCues, shipLoops } from '../src/audio/shipCues';
import { mixInto, mixPan, stereo, type Stereo } from '../src/audio/dsp';
import { fireLoop } from '../src/audio/foley';
import { dbToGain, energyToLufs, integratedLoudness, KEnergy, normalizeLoudness } from '../src/audio/loudness';
import { score, scoreSegments } from '../src/audio/music';
import { FOLEY_SOUNDS, shot, SOUNDS, SR, voiceChain, type Buf } from '../src/audio/synth';
import { VOICE_DELAY } from '../src/episodes/schema';
import { Rng } from '../src/engine/rng';
import { decodeAudio, genDir, loadEpisode, outDir } from './lib/episode';

const id = process.argv[2];
if (!id) {
  console.error('Uso: npm run audio -- <episodio>');
  process.exit(1);
}
const { ep, tl, manifest } = await loadEpisode(id);
const N = Math.ceil((tl.duration + 0.5) * SR);
const vol = ep.audio.volume;
const lufs = (ch: Float32Array[]) => integratedLoudness(ch, SR);

// ---- voz (mono, centro) ----
const voice = new Float32Array(N);
for (const v of manifest?.beats ?? []) {
  const pcm = await decodeAudio(resolve(genDir(id), v.file));
  mixInto(voice, pcm, tl.beats[v.index].start + VOICE_DELAY, 1);
}
if (!manifest) console.warn('⚠ Sem narração (rode `npm run voice -- ' + id + '` antes).');
const hasVoice = !!manifest && voice.some((x) => x !== 0);
if (hasVoice) {
  // Nível de entrada fixo: o compressor da cadeia de voz trabalha igual em qualquer episódio.
  const g = dbToGain(-20 - lufs([voice]));
  for (let i = 0; i < N; i++) voice[i] *= g;
}
voice.set(voiceChain(voice));

// ---- efeitos e foley ----
const sfx = stereo(N);
const cache = new Map<string, Buf>();
const synth = (s: CueSound, seed: number): Buf => {
  const key = `${s}:${seed}`;
  let b = cache.get(key);
  if (!b) {
    if (s === 'shot') b = shot(seed);
    else if (s === 'cannon') b = shot(seed + 99, true);
    else if (s in FOLEY_SOUNDS) b = FOLEY_SOUNDS[s as keyof typeof FOLEY_SOUNDS](seed);
    else b = SOUNDS[s as keyof typeof SOUNDS](seed);
    cache.set(key, b);
  }
  return b;
};
const cues = [...buildCues(ep, tl), ...shipCues(ep, tl)];
for (const c of cues) mixPan(sfx, synth(c.sound, c.seed), c.t, c.gain, c.pan ?? 0);
const loops = [...buildLoops(ep, tl), ...shipLoops(ep, tl)];
for (const l of loops) mixPan(sfx, fireLoop(l.to - l.from, l.seed + 1), l.from, l.gain, l.pan ?? 0);

// Tropel de cascos/passos de massa: ruído grave pulsando, proporcional à marcha.
{
  const rng = new Rng(7);
  let lp = 0;
  let target = 0;
  let L = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    if (i % 480 === 0) target = marchLevel(ep, tl, t); // a cada 10 ms
    L += 0.0005 * (target - L);
    lp += 0.02 * (rng.next() * 2 - 1 - lp);
    const gallop = 0.55 + 0.45 * Math.abs(Math.sin(Math.PI * t * 5.3)) * Math.abs(Math.sin(Math.PI * t * 3.1));
    const s = lp * 2.2 * L * gallop * 0.35;
    sfx[0][i] += s;
    sfx[1][i] += s;
  }
}

// ---- ambiente e música ----
const amb = ambience(ep, tl, N, ep.world.seed);
const mus: Stereo = ep.audio.music ? score(ep, tl, N, ep.world.seed) : stereo(N);
// Proteção: uma amostra NaN/infinita silenciaria o mix inteiro na normalização.
for (const [name, st] of [['efeitos', sfx], ['ambiente', amb], ['música', mus]] as const) {
  let bad = 0;
  for (const ch of st) for (let i = 0; i < ch.length; i++) if (!Number.isFinite(ch[i])) { ch[i] = 0; bad++; }
  if (bad) console.warn(`⚠ ${name}: ${bad} amostras inválidas zeradas`);
}

// ---- detector de fala (para o ducking) ----
// RMS em quadros de 10 ms; "fala" = acima de (pico de RMS − 32 dB). Antecipação de 80 ms e soltura de 350 ms.
const FR = 480;
const frames = Math.ceil(N / FR);
const speech = new Float32Array(frames);
{
  const rms = new Float32Array(frames);
  let mx = 0;
  for (let f = 0; f < frames; f++) {
    let s = 0;
    const a = f * FR, b = Math.min(N, a + FR);
    for (let i = a; i < b; i++) s += voice[i] * voice[i];
    rms[f] = Math.sqrt(s / Math.max(1, b - a));
    mx = Math.max(mx, rms[f]);
  }
  const th = mx * dbToGain(-32);
  const raw = rms.map((r) => (r > th ? 1 : 0));
  // Fecha buracos curtos entre palavras (< 250 ms) e antecipa 80 ms.
  const hold = 25, pre = 8;
  let last = -1e9;
  for (let f = 0; f < frames; f++) {
    if (raw[f]) last = f;
    speech[f] = f - last <= hold ? 1 : 0;
  }
  for (let f = 0; f < frames - pre; f++) if (raw[f + pre]) speech[f] = 1;
  // Suaviza (ataque ~40 ms, soltura ~350 ms).
  let e = 0;
  for (let f = 0; f < frames; f++) {
    const k = speech[f] > e ? 1 - Math.exp(-1 / 4) : 1 - Math.exp(-1 / 35);
    e += k * (speech[f] - e);
    speech[f] = e;
  }
}
const speechAt = (i: number) => speech[Math.min(frames - 1, Math.floor(i / FR))];

// ---- níveis relativos à voz ----
// Distâncias abaixo da voz (LU), medidas na camada inteira; os `volume` do episódio ajustam em volta do padrão.
// Voz no centro = mesma amostra em L e R: mede como estéreo, igual às camadas.
const ref = hasVoice ? lufs([voice, voice]) : -17;
const trim = (v: number, def: number) => 20 * Math.log10(Math.max(1e-4, v / def));
const place = (s: Stereo, below: number, trimDb: number) => {
  const l = lufs(s);
  if (!isFinite(l)) return;
  const g = dbToGain(ref - below - l + trimDb);
  for (const ch of s) for (let i = 0; i < ch.length; i++) ch[i] *= g;
};
place(sfx, 8, trim(vol.sfx, 0.4));
// Campo aberto é quase só vento (ruído): no mesmo nível dos outros biomas vira chiado constante. Fica 8 LU mais baixo.
place(amb, defaultBed(ep) === 'field' ? 21 : 13, trim(vol.ambience, 0.35));
place(mus, 9, trim(vol.music, 0.35));
// Efeitos: compressor/limitador suave do barramento — nenhuma pancada passa do pico da voz.
{
  let vp = 0;
  for (let i = 0; i < N; i++) vp = Math.max(vp, Math.abs(voice[i]));
  const ceil = (vp || 0.5) * 0.85 * vol.voice;
  for (const ch of sfx) for (let i = 0; i < N; i++) ch[i] = ceil * Math.tanh(ch[i] / ceil);
}

// Ducking: música −7 dB, ambiente −4 dB, efeitos −6 dB durante a fala.
const DUCK = { mus: dbToGain(-7), amb: dbToGain(-4), sfx: dbToGain(-6) };
const out = stereo(N);
const voiceOut = new Float32Array(N);
const beds = stereo(N);
for (let i = 0; i < N; i++) {
  const s = speechAt(i);
  const gm = 1 - s * (1 - DUCK.mus), ga = 1 - s * (1 - DUCK.amb), gs = 1 - s * (1 - DUCK.sfx);
  const v = voice[i] * vol.voice;
  voiceOut[i] = v;
  for (let ch = 0; ch < 2; ch++) {
    const bed = mus[ch][i] * gm + amb[ch][i] * ga + sfx[ch][i] * gs;
    beds[ch][i] = bed;
    out[ch][i] = v + bed;
  }
}

// ---- loudness final ----
const { target, truePeak: tpCeil } = ep.audio.loudness;
// 0,4 dB de folga para o encoder AAC do render (a compressão cria picos entre amostras).
const norm = normalizeLoudness(out, SR, target, tpCeil - 0.4);

// ---- relatório: voz por cima das camadas, beat a beat (só nos trechos com fala) ----
{
  const g = dbToGain(norm.gainDb);
  const kv = new KEnergy([voiceOut.map((x) => x * g), voiceOut.map((x) => x * g)], SR);
  const kb = new KEnergy(beds.map((c) => c.map((x) => x * g)), SR);
  const rows: string[] = [];
  let worst = Infinity;
  for (const b of tl.beats) {
    let ev = 0, eb = 0, n = 0;
    for (let f = Math.floor((b.start * SR) / FR); f < Math.min(frames, Math.floor((b.end * SR) / FR)); f++) {
      if (speech[f] < 0.9) continue;
      ev += kv.mean(f * FR, (f + 1) * FR);
      eb += kb.mean(f * FR, (f + 1) * FR);
      n++;
    }
    const kbAll = kb.mean(Math.floor(b.start * SR), Math.floor(b.end * SR));
    if (!n) {
      rows.push(`  #${String(b.index).padStart(2)}  sem fala            camadas ${energyToLufs(kbAll).toFixed(1).padStart(6)} LUFS`);
      continue;
    }
    const lv = energyToLufs(ev / n), lb = energyToLufs(eb / n);
    worst = Math.min(worst, lv - lb);
    rows.push(`  #${String(b.index).padStart(2)}  voz ${lv.toFixed(1).padStart(6)}  camadas sob a fala ${lb.toFixed(1).padStart(6)}  margem ${(lv - lb).toFixed(1).padStart(5)} LU`);
  }
  const segs = scoreSegments(ep, tl).map((s) => `${s.section}@${s.start.toFixed(0)}s`).join(' → ');
  console.log(`Trilha: ${segs}`);
  console.log('Voz × camadas (loudness K-ponderada durante a fala):');
  console.log(rows.join('\n'));
  if (isFinite(worst)) console.log(`  menor margem voz − camadas: ${worst.toFixed(1)} LU`);
}

// ---- WAV 16-bit estéreo (com dither TPDF) ----
function wav(st: Stereo): Buffer {
  const data = Buffer.alloc(44 + N * 4);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + N * 4, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(SR, 24);
  data.writeUInt32LE(SR * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(N * 4, 40);
  const dither = new Rng(99);
  for (let i = 0; i < N; i++)
    for (let ch = 0; ch < 2; ch++) {
      const d = (dither.next() - dither.next()) / 32768;
      const v = Math.max(-1, Math.min(1, st[ch][i] + d));
      data.writeInt16LE(Math.round(v * 32767), 44 + i * 4 + ch * 2);
    }
  return data;
}
const data = wav(out);
mkdirSync(genDir(id), { recursive: true });
writeFileSync(resolve(genDir(id), 'mix.wav'), data);
// `--camadas`: cada camada separada (com ducking e o mesmo ganho final) em out/<id>/camadas/, para achar ruídos de ouvido.
if (process.argv.includes('--camadas')) {
  const dir = resolve(outDir(id), 'camadas');
  mkdirSync(dir, { recursive: true });
  const g = dbToGain(norm.after - norm.before);
  const layer = (src: Stereo | Float32Array, duck: number) => {
    const st = stereo(N);
    for (let i = 0; i < N; i++) {
      const k = g * (1 - speechAt(i) * (1 - duck));
      for (let ch = 0; ch < 2; ch++) st[ch][i] = (src instanceof Float32Array ? src[i] : src[ch][i]) * k;
    }
    return st;
  };
  writeFileSync(resolve(dir, 'voz.wav'), wav(layer(voiceOut, 1)));
  writeFileSync(resolve(dir, 'trilha.wav'), wav(layer(mus, DUCK.mus)));
  writeFileSync(resolve(dir, 'efeitos.wav'), wav(layer(sfx, DUCK.sfx)));
  writeFileSync(resolve(dir, 'ambiente.wav'), wav(layer(amb, DUCK.amb)));
  console.log(`  camadas → out/${id}/camadas/ (voz, trilha, efeitos, ambiente)`);
}
console.log(
  `✔ Áudio: ${cues.length} efeitos, ${loops.length} loops, ${(N / SR).toFixed(1)} s → public/generated/${id}/mix.wav\n` +
    `  loudness ${norm.before.toFixed(1)} → ${norm.after.toFixed(1)} LUFS (alvo ${target}), pico verdadeiro ${norm.truePeak.toFixed(2)} dBTP (teto ${tpCeil})`,
);
