/**
 * Monta a trilha completa do episódio: narração + efeitos + música, com "ducking"
 * (música e efeitos baixam quando a voz fala). Saída: public/generated/<id>/mix.wav
 *
 *   npm run audio -- <episodio>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildCues, marchLevel, type CueSound } from '../src/audio/cues';
import { music, shot, SOUNDS, SR, voiceChain, type Buf } from '../src/audio/synth';
import { VOICE_DELAY } from '../src/episodes/schema';
import { Rng } from '../src/engine/rng';
import { decodeAudio, genDir, loadEpisode } from './lib/episode';

const id = process.argv[2];
if (!id) {
  console.error('Uso: npm run audio -- <episodio>');
  process.exit(1);
}
const { ep, tl, manifest } = await loadEpisode(id);
const N = Math.ceil((tl.duration + 0.5) * SR);
const vol = ep.audio.volume;

function mixInto(dst: Buf, src: Buf, at: number, gain: number) {
  const o = Math.floor(at * SR);
  for (let i = 0; i < src.length && o + i < dst.length; i++) if (o + i >= 0) dst[o + i] += src[i] * gain;
}

// ---- voz ----
const voice = new Float32Array(N);
for (const v of manifest?.beats ?? []) {
  const pcm = await decodeAudio(resolve(genDir(id), v.file));
  mixInto(voice, pcm, tl.beats[v.index].start + VOICE_DELAY, 1);
}
voice.set(voiceChain(voice));
if (!manifest) console.warn('⚠ Sem narração (rode `npm run voice -- ' + id + '` antes).');

// ---- efeitos ----
const sfx = new Float32Array(N);
const cache = new Map<string, Buf>();
const synth = (s: CueSound, seed: number): Buf => {
  const key = `${s}:${seed}`;
  let b = cache.get(key);
  if (!b) {
    b = s === 'shot' ? shot(seed) : s === 'cannon' ? shot(seed + 99, true) : SOUNDS[s](seed);
    cache.set(key, b);
  }
  return b;
};
const cues = buildCues(ep, tl);
for (const c of cues) mixInto(sfx, synth(c.sound, c.seed), c.t, c.gain);

// Tropel de cascos/passos: ruído grave pulsando, proporcional à marcha.
{
  const rng = new Rng(7);
  let lp = 0;
  let target = 0;
  let L = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    if (i % 480 === 0) target = marchLevel(ep, tl, t); // a cada 10 ms
    L += 0.0005 * (target - L); // suaviza entradas e saídas
    lp += 0.02 * (rng.next() * 2 - 1 - lp);
    const gallop = 0.55 + 0.45 * Math.abs(Math.sin(Math.PI * t * 5.3)) * Math.abs(Math.sin(Math.PI * t * 3.1));
    sfx[i] += lp * 2.2 * L * gallop;
  }
}

// ---- música ----
const mus = ep.audio.music ? music(N / SR, (t) => tl.env('music', t, 0.4), 3) : new Float32Array(N);

// ---- mix com ducking ----
// A voz é a referência: o pico da fala fica em ~0,85; efeitos e música vêm abaixo dela.
const peakOf = (b: Buf) => b.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const vPeak = peakOf(voice);
const vGain = vPeak > 0 ? 0.85 / vPeak : 1;
// Efeitos e música são medidos em separado e limitados (nada de explosão engolindo a fala).
const sPeak = peakOf(sfx) || 1;
const mPeak = peakOf(mus) || 1;
const limit = (x: number, ceil: number) => ceil * Math.tanh(x / ceil);

const out = new Float32Array(N);
let env = 0;
for (let i = 0; i < N; i++) {
  const v = voice[i] * vGain * vol.voice;
  const a = Math.abs(v);
  env += (a > env ? 0.01 : 0.00012) * (a - env);
  const duck = 1 - 0.65 * Math.min(1, env * 5); // abaixa efeitos/música enquanto há fala
  const fx = limit((sfx[i] / sPeak) * 1.6, 0.9) * vol.sfx * (0.5 + 0.5 * duck);
  const mu = (mus[i] / mPeak) * vol.music * duck;
  out[i] = limit(v + fx + mu, 0.98);
}

// ---- WAV 16-bit mono ----
const data = Buffer.alloc(44 + N * 2);
data.write('RIFF', 0);
data.writeUInt32LE(36 + N * 2, 4);
data.write('WAVEfmt ', 8);
data.writeUInt32LE(16, 16);
data.writeUInt16LE(1, 20);
data.writeUInt16LE(1, 22);
data.writeUInt32LE(SR, 24);
data.writeUInt32LE(SR * 2, 28);
data.writeUInt16LE(2, 32);
data.writeUInt16LE(16, 34);
data.write('data', 36);
data.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, out[i])) * 32767), 44 + i * 2);
mkdirSync(genDir(id), { recursive: true });
writeFileSync(resolve(genDir(id), 'mix.wav'), data);
console.log(`✔ Áudio: ${cues.length} efeitos, ${(N / SR).toFixed(1)} s → public/generated/${id}/mix.wav`);
