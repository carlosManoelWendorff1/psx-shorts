/**
 * Exporta um episódio para MP4, quadro a quadro (sem travadas, sem depender da velocidade do PC).
 *
 *   npm run render -- <episodio> [--out arquivo.mp4] [--from 0] [--to 10] [--crf 18]
 *
 * Sobe o Vite, abre o Chrome sem janela, pede cada quadro para a página e manda direto pro ffmpeg.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { once } from 'node:events';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import ffmpegPath from 'ffmpeg-static';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { findChrome } from './lib/chrome';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    from: { type: 'string' },
    to: { type: 'string' },
    crf: { type: 'string', default: '26' },
  },
});

const id = positionals[0];
if (!id) {
  console.error('Uso: npm run render -- <episodio> [--out arquivo.mp4] [--from s] [--to s]');
  process.exit(1);
}
if (!ffmpegPath) throw new Error('ffmpeg-static não encontrou um binário para este sistema.');

const out = resolve(values.out ?? `out/${id}.mp4`);
mkdirSync(dirname(out), { recursive: true });

const server = await createServer({ logLevel: 'error', server: { port: 0 } });
await server.listen();
const address = server.httpServer?.address();
const port = typeof address === 'object' && address ? address.port : 5173;

const browser = await puppeteer.launch({
  executablePath: findChrome(),
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-background-timer-throttling'],
});

try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('[página]', e.message));
  page.on('console', (m) => m.type() === 'error' && console.error('[console]', m.text()));
  await page.goto(`http://localhost:${port}/?ep=${encodeURIComponent(id)}&render=1`);
  await page.waitForFunction(() => window.__studio?.isReady === true, { timeout: 120_000 });
  const info = await page.evaluate(() => ({ fps: window.__studio!.fps, frames: window.__studio!.frames }));

  const first = Math.max(0, Math.floor(Number(values.from ?? 0) * info.fps));
  const last = Math.min(info.frames, values.to ? Math.ceil(Number(values.to) * info.fps) : info.frames);
  const total = last - first;
  console.log(`▶ ${id}: ${total} quadros a ${info.fps} fps → ${out}`);

  const wav = resolve('public/generated', id, 'mix.wav');
  const audioArgs = existsSync(wav)
    ? ['-ss', String(first / info.fps), '-i', wav, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '192k', '-shortest']
    : [];
  if (!audioArgs.length) console.warn(`⚠ Sem áudio (rode \`npm run audio -- ${id}\`). Gerando vídeo mudo.`);
  const ff = spawn(ffmpegPath, [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(info.fps), '-c:v', 'mjpeg', '-i', '-',
    ...audioArgs,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', values.crf!, '-preset', 'medium',
    '-movflags', '+faststart', out,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });

  const started = Date.now();
  for (let i = first; i < last; i++) {
    const url = await page.evaluate((n) => window.__studio!.renderFrame(n), i);
    const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
    const done = i - first + 1;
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
  await browser.close();
  await server.close();
}
