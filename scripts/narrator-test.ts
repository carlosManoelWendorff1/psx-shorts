/**
 * Teste de narrador: gera referências sintéticas graves/melancólicas e amostras locais (Chatterbox)
 * com e sem tratamento de voz. Saída: out/narrador-teste/
 *
 *   npx tsx scripts/narrator-test.ts
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ffmpeg, ROOT } from './lib/episode';
import { applyVoiceFx, edgeTTS, localTTS, type LocalJob, type ResolvedVoice } from './lib/tts';

const REF_TEXT =
  'Ninguém lembra exatamente quando tudo começou. Só lembram do frio... e do silêncio que veio depois. ' +
  'As ruas continuavam ali. As casas também. Mas as pessoas... essas nunca mais voltaram.';
const LINES = ['Ouro Preto. Uma noite qualquer de inverno.', 'Do outro lado... alguém já esperava por eles.'];

const CANDIDATES = [
  { name: 'A-antonio-grave', voice: 'pt-BR-AntonioNeural', rate: '-14%', pitch: '-8Hz' },
  { name: 'B-william', voice: 'en-AU-WilliamMultilingualNeural', rate: '-12%', pitch: '+0Hz' },
  { name: 'C-giuseppe', voice: 'it-IT-GiuseppeMultilingualNeural', rate: '-12%', pitch: '+0Hz' },
];

const dir = resolve(ROOT, 'out/narrador-teste');
const refDir = resolve(ROOT, 'vozes-sinteticas');
mkdirSync(dir, { recursive: true });

const jobs: LocalJob[] = [];
for (const c of CANDIDATES) {
  const mp3 = resolve(refDir, `narrador-${c.name}.mp3`);
  const ref = resolve(refDir, `narrador-${c.name}.wav`);
  writeFileSync(mp3, await edgeTTS({ provider: 'edge', voice: c.voice, rate: c.rate, pitch: c.pitch, volume: '+0%', style: 0, exaggeration: 0 }, REF_TEXT));
  spawnSync(ffmpeg(), ['-y', '-loglevel', 'error', '-i', mp3, '-ac', '1', '-ar', '24000', ref]);
  unlinkSync(mp3);
  const v: ResolvedVoice = { provider: 'local', voice: c.name, rate: '+0%', pitch: '+0Hz', volume: '+0%', style: 0, exaggeration: 0.35, ref: `vozes-sinteticas/narrador-${c.name}.wav` };
  LINES.forEach((text, i) => jobs.push({ text, out: resolve(dir, `${c.name}_${i + 1}.wav`), voice: v }));
}
localTTS(ROOT, jobs);

// Mesmas falas com tratamento de "voz de trailer": 2 semitons abaixo + graves.
for (const j of jobs) {
  const fx = applyVoiceFx(ffmpeg(), j.out, { pitch: -2, warmth: 5 });
  copyFileSync(fx, j.out.replace('.wav', '_grave.wav'));
  unlinkSync(fx);
}
console.log('\n✔ Ouça em out/narrador-teste/ (A, B, C; cada um normal e _grave)');
