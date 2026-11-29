/**
 * Gera vozes de referência SINTÉTICAS (Edge TTS) para o TTS local imitar — sem usar a voz de ninguém.
 * Útil para testar a qualidade do Chatterbox com sotaque brasileiro antes de gravar vozes reais.
 *
 *   npm run refs
 *
 * Saída: vozes-sinteticas/<personagem>.wav
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ffmpeg, ROOT } from './lib/episode';
import { edgeTTS } from './lib/tts';

const REFS = {
  narrador: {
    voice: 'pt-BR-AntonioNeural', rate: '-6%',
    text: 'Em mil novecentos e noventa e sete, uma equipe de pesquisadores desceu às minas de Ouro Preto. O que eles encontraram lá embaixo... ninguém nunca conseguiu explicar. Até hoje, os moradores evitam passar pela praça depois da meia-noite.',
  },
  baiano: {
    voice: 'fr-FR-RemyMultilingualNeural', rate: '+0%',
    text: 'Ô tenente, com todo o respeito, eu já vi muita coisa nessa vida, viu? Já vi jacaré em piscina, já vi cobra dentro de bota... mas um buraco brilhando no meio da praça? Isso aí é novidade pra mim, rapaz.',
  },
  rafaela: {
    voice: 'pt-BR-FranciscaNeural', rate: '+0%',
    text: 'Atenção, pelotão. Ninguém atira sem ordem minha. Formação em cunha, dois metros de distância, rádio ligado o tempo todo. Se alguém perder contato, volta pro ponto de reunião e espera. Entendido? Então vamos.',
  },
};

const dir = resolve(ROOT, 'vozes-sinteticas');
mkdirSync(dir, { recursive: true });
for (const [name, r] of Object.entries(REFS)) {
  const mp3 = resolve(dir, `${name}.mp3`);
  writeFileSync(mp3, await edgeTTS({ provider: 'edge', voice: r.voice, rate: r.rate, pitch: '+0Hz', volume: '+0%', style: 0, exaggeration: 0.5 }, r.text));
  const wav = resolve(dir, `${name}.wav`);
  const p = spawnSync(ffmpeg(), ['-y', '-loglevel', 'error', '-i', mp3, '-ac', '1', '-ar', '24000', wav]);
  if (p.status !== 0) throw new Error(`ffmpeg falhou em ${name}`);
  unlinkSync(mp3);
  console.log(`  ✔ vozes-sinteticas/${name}.wav`);
}
