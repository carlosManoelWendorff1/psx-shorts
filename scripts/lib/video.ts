import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { once } from 'node:events';
import { dirname, resolve } from 'node:path';
import { segmentFrames, type Segment } from './beats';
import { ffmpeg, genDir } from './episode';
import { dataUrlToBuffer, openStudio } from './studio';

export interface RenderOptions {
  id: string;
  out: string;
  crf: string;
  /** Trechos (segundos) a exportar, em ordem. Sem isso: o episódio inteiro. */
  segments?: Segment[];
  /** Escala da resolução de saída (preview: 0.5). */
  scale?: number;
  /** fps de saída; precisa dividir o fps do episódio (preview: 15). Padrão: o do episódio. */
  fps?: number;
  preset?: string;
  /** Qualidade do JPEG pedido à página. */
  quality?: number;
}

/**
 * Exporta quadro a quadro: a página desenha cada quadro e o ffmpeg monta o MP4.
 * O áudio (public/generated/<id>/mix.wav) é recortado com os mesmos trechos.
 */
export async function renderVideo(o: RenderOptions): Promise<void> {
  const out = resolve(o.out);
  mkdirSync(dirname(out), { recursive: true });
  const scale = o.scale ?? 1;
  const { page, close } = await openStudio(o.id, scale !== 1 ? { scale: String(scale) } : {});
  try {
    const info = await page.evaluate(() => ({ fps: window.__studio!.fps, frames: window.__studio!.frames, duration: window.__studio!.duration }));
    const step = o.fps ? Math.max(1, Math.round(info.fps / o.fps)) : 1;
    const outFps = info.fps / step;
    const segs = o.segments ?? [{ start: 0, end: info.duration }];
    const frames = segmentFrames(segs, info.fps, info.frames, step);
    if (!frames.length) throw new Error('Nenhum quadro no trecho pedido.');
    const total = frames.length;
    console.log(`▶ ${o.id}: ${total} quadros a ${outFps} fps${scale !== 1 ? ` (escala ${scale})` : ''} → ${out}`);

    const wav = resolve(genDir(o.id), 'mix.wav');
    let audioArgs: string[] = [];
    if (existsSync(wav)) {
      // Mesmo recorte do vídeo: cada trecho em quadros inteiros, depois concatena.
      const parts = segs.map((s, i) => {
        const a = Math.max(0, Math.round(s.start * info.fps)) / info.fps;
        const b = Math.min(info.frames, Math.round(s.end * info.fps)) / info.fps;
        return `[1:a]atrim=start=${a.toFixed(4)}:end=${b.toFixed(4)},asetpts=PTS-STARTPTS[a${i}]`;
      });
      const filter = `${parts.join(';')};${segs.map((_, i) => `[a${i}]`).join('')}concat=n=${segs.length}:v=0:a=1[aout]`;
      audioArgs = ['-i', wav, '-filter_complex', filter, '-map', '0:v', '-map', '[aout]', '-c:a', 'aac', '-b:a', '192k', '-shortest'];
    } else console.warn(`⚠ Sem áudio (rode \`npm run audio -- ${o.id}\`). Gerando vídeo mudo.`);

    const ff = spawn(ffmpeg(), [
      '-y', '-loglevel', 'error',
      '-f', 'image2pipe', '-framerate', String(outFps), '-c:v', 'mjpeg', '-i', '-',
      ...audioArgs,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', o.crf, '-preset', o.preset ?? 'medium',
      '-movflags', '+faststart', out,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });

    const started = Date.now();
    for (const [n, i] of frames.entries()) {
      const url = await page.evaluate((k, q) => window.__studio!.renderFrame(k, q), i, o.quality ?? 0.92);
      if (!ff.stdin.write(dataUrlToBuffer(url))) await once(ff.stdin, 'drain');
      const done = n + 1;
      if (done % 30 === 0 || done === total) {
        const fps = done / ((Date.now() - started) / 1000);
        process.stdout.write(`\r  ${done}/${total} quadros · ${fps.toFixed(1)} q/s · faltam ~${Math.ceil((total - done) / fps)} s   `);
      }
    }
    ff.stdin.end();
    const [code] = await once(ff, 'close');
    if (code !== 0) throw new Error(`ffmpeg saiu com código ${code}`);
    console.log(`\n✔ Pronto: ${out}`);
  } finally {
    await close();
  }
}
