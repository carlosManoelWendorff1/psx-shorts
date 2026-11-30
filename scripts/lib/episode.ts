import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ffmpegPath from 'ffmpeg-static';
import { applyVoice, Episode, type EpisodeInput, type VoiceManifest } from '../../src/episodes/schema';
import { Timeline } from '../../src/engine/timeline';
import { SR } from '../../src/audio/synth';

export const ROOT = resolve(import.meta.dirname, '../..');
export const genDir = (id: string) => resolve(ROOT, 'public/generated', id);

export function ffmpeg(): string {
  if (!ffmpegPath) throw new Error('ffmpeg-static não encontrou um binário para este sistema.');
  return ffmpegPath;
}

/** Pasta do episódio: historias/<id>/ ou laboratorio/<id>/. */
export function episodeDir(id: string): string {
  for (const base of ['historias', 'laboratorio']) {
    const dir = resolve(ROOT, base, id);
    if (existsSync(resolve(dir, 'episodio.ts'))) return dir;
  }
  throw new Error(`Episódio não encontrado: historias/${id}/episodio.ts (nem em laboratorio/). Crie com \`npm run novo -- ${id}\`.`);
}

/** Saída do episódio: out/<id>/ (video.mp4, capa.png, publicacao.md, qa/). */
export function outDir(id: string): string {
  return resolve(ROOT, 'out', id);
}

/** Carrega e valida o episódio; aplica a narração gerada (se houver). */
export async function loadEpisode(id: string, withVoice = true): Promise<{ ep: Episode; tl: Timeline; manifest: VoiceManifest | null }> {
  const file = resolve(episodeDir(id), 'episodio.ts');
  const mod = (await import(pathToFileURL(file).href)) as { default: EpisodeInput };
  const parsed = Episode.safeParse(mod.default);
  if (!parsed.success) throw new Error(`Roteiro inválido:\n${parsed.error.issues.map((i) => `• ${i.path.join('.')}: ${i.message}`).join('\n')}`);
  const manifestFile = resolve(genDir(id), 'voice.json');
  const manifest = withVoice && existsSync(manifestFile) ? (JSON.parse(readFileSync(manifestFile, 'utf8')) as VoiceManifest) : null;
  const ep = applyVoice(parsed.data, manifest);
  return { ep, tl: new Timeline(ep.beats), manifest };
}

/** Decodifica qualquer áudio para PCM float mono a 48 kHz. */
export function decodeAudio(file: string): Promise<Float32Array> {
  return new Promise((res, rej) => {
    const p = spawn(ffmpeg(), ['-loglevel', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(SR), 'pipe:1']);
    const chunks: Buffer[] = [];
    p.stdout.on('data', (c: Buffer) => chunks.push(c));
    p.on('error', rej);
    p.on('close', (code) => {
      if (code !== 0) return rej(new Error(`ffmpeg falhou ao decodificar ${file}`));
      const all = Buffer.concat(chunks);
      res(new Float32Array(all.buffer, all.byteOffset, Math.floor(all.byteLength / 4)).slice());
    });
  });
}

export function loadDotEnv(): void {
  const f = resolve(ROOT, '.env');
  if (existsSync(f)) process.loadEnvFile(f);
}
