/**
 * Teste de elenco: gera a mesma fala em várias vozes grátis (Edge) para ouvir e escolher.
 *
 *   npm run voices                                   # fala padrão
 *   npm run voices -- "Tenente, isso aí não tá no manual não."
 *
 * Saída: out/vozes/<voz>.mp3 — depois coloque a escolhida em `audio.cast` do episódio.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT } from './lib/episode';
import { edgeTTS } from './lib/tts';

const text = process.argv[2] ?? 'Tenente... isso aí não tá no manual não. Mas se a senhora mandar, a gente vai.';
const voices = [
  // português do Brasil (nativas)
  ['pt-BR-AntonioNeural', '+0%', '+0Hz'],
  ['pt-BR-AntonioNeural', '-6%', '-18Hz'],
  ['pt-BR-FranciscaNeural', '+0%', '+0Hz'],
  ['pt-BR-ThalitaMultilingualNeural', '+0%', '+0Hz'],
  // multilíngues: falam português, podem ter sotaque
  ['en-US-AndrewMultilingualNeural', '+0%', '+0Hz'],
  ['en-US-BrianMultilingualNeural', '+0%', '+0Hz'],
  ['en-AU-WilliamMultilingualNeural', '+0%', '+0Hz'],
  ['fr-FR-RemyMultilingualNeural', '+0%', '+0Hz'],
  ['it-IT-GiuseppeMultilingualNeural', '+0%', '+0Hz'],
  ['en-US-AvaMultilingualNeural', '+0%', '+0Hz'],
  ['en-US-EmmaMultilingualNeural', '+0%', '+0Hz'],
  ['fr-FR-VivienneMultilingualNeural', '+0%', '+0Hz'],
  // português de Portugal
  ['pt-PT-DuarteNeural', '+0%', '+0Hz'],
] as const;

const dir = resolve(ROOT, 'out/vozes');
mkdirSync(dir, { recursive: true });
for (const [voice, rate, pitch] of voices) {
  const name = `${voice}${pitch !== '+0Hz' ? `_${pitch}` : ''}.mp3`;
  try {
    writeFileSync(resolve(dir, name), await edgeTTS({ provider: 'edge', voice, rate, pitch, volume: '+0%', style: 0, exaggeration: 0.5 }, text));
    console.log(`  ✔ ${name}`);
  } catch (e) {
    console.log(`  ✗ ${voice}: ${(e as Error).message}`);
  }
}
console.log(`\nOuça em out/vozes/ e coloque a escolhida no episódio, ex.:\n  audio: { cast: { baiano: { voice: 'en-US-AndrewMultilingualNeural' } } }`);
