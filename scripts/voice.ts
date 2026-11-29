/**
 * Gera a narração e as falas de cada beat e salva o manifesto com as durações.
 *
 *   npm run voice -- <episodio>
 *
 * Quem fala: o narrador (`audio.voice`) ou um personagem (`beat.speaker`, definido em `audio.cast`).
 * O clima (`beat.mood`) varia velocidade, volume e emoção. Serviços: Edge (grátis), ElevenLabs, ou local (Chatterbox).
 * Falas já geradas ficam em cache.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { narrationText, type VoiceManifest } from '../src/episodes/schema';
import { SR } from '../src/audio/synth';
import { decodeAudio, ffmpeg, genDir, loadDotEnv, loadEpisode, ROOT } from './lib/episode';
import { applyVoiceFx, localTTS, resolveVoice, synthesize, type LocalJob, type ResolvedVoice } from './lib/tts';

const id = process.argv[2];
if (!id) {
  console.error('Uso: npm run voice -- <episodio>');
  process.exit(1);
}
loadDotEnv();
const { ep } = await loadEpisode(id, false);
mkdirSync(resolve(genDir(id), 'voice'), { recursive: true });

const lines: { index: number; file: string; v: ResolvedVoice }[] = [];
const local: LocalJob[] = [];
for (const [index, beat] of ep.beats.entries()) {
  const text = narrationText(beat);
  if (!text) continue;
  const v = resolveVoice(ep, beat);
  const hash = createHash('sha1').update(JSON.stringify([v, text])).digest('hex').slice(0, 10);
  const file = `voice/${index}-${hash}.${v.provider === 'local' ? 'wav' : 'mp3'}`;
  const abs = resolve(genDir(id), file);
  lines.push({ index, file, v });
  if (existsSync(abs)) continue;
  const who = beat.speaker ?? 'narrador';
  process.stdout.write(`  🎙 ${index + 1} ${who}${beat.mood ? ` (${beat.mood})` : ''} [${v.provider}]: "${text.slice(0, 44)}${text.length > 44 ? '…' : ''}"\n`);
  if (v.provider === 'local') local.push({ text, out: abs, voice: v });
  else writeFileSync(abs, await synthesize(v, text));
}
localTTS(ROOT, local);

const manifest: VoiceManifest = { voice: `${ep.audio.provider}:${ep.audio.voice}`, beats: [] };
for (const { index, file, v } of lines) {
  const abs = applyVoiceFx(ffmpeg(), resolve(genDir(id), file), v.fx);
  const rel = abs.slice(genDir(id).length + 1).split('\\').join('/');
  const pcm = await decodeAudio(abs);
  manifest.beats.push({ index, file: rel, duration: pcm.length / SR });
}
writeFileSync(resolve(genDir(id), 'voice.json'), JSON.stringify(manifest, null, 2));
const total = manifest.beats.reduce((s, b) => s + b.duration, 0);
console.log(`✔ Narração: ${manifest.beats.length} falas, ${total.toFixed(1)} s de voz → public/generated/${id}/voice.json`);
