/**
 * Exporta a identidade visual do canal (avatar, logo, banner → out/branding/) e as capas dos episódios (→ out/<id>/capa.png).
 *
 *   npm run brand            → out/branding/*.png
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { outDir, ROOT } from './lib/episode';
import { findChrome } from './lib/chrome';

// Peças do canal + uma capa por história com capa.ts. `npm run brand -- capa-<id>` exporta só a pedida.
const CAPAS = readdirSync(resolve(ROOT, 'historias')).filter((id) => existsSync(resolve(ROOT, 'historias', id, 'capa.ts'))).map((id) => `capa-${id}`);
const KINDS = process.argv.slice(2).length ? process.argv.slice(2) : ['avatar', 'logo', 'banner', ...CAPAS];
const dir = resolve(ROOT, 'out/branding');
mkdirSync(dir, { recursive: true });

const server = await createServer({ logLevel: 'error', server: { port: 0 } });
await server.listen();
const address = server.httpServer?.address();
const port = typeof address === 'object' && address ? address.port : 5173;
const browser = await puppeteer.launch({ executablePath: findChrome(), headless: true, args: ['--ignore-gpu-blocklist'] });
try {
  for (const kind of KINDS) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(`[${kind}]`, e.message));
    await page.goto(`http://localhost:${port}/brand.html?kind=${kind}`);
    await page.waitForFunction(() => window.__brand?.ready === true, { timeout: 120_000 });
    const url = await page.evaluate(() => window.__brand!.png());
    // Capas vão para a pasta do episódio (out/<id>/capa.png); o resto, para out/branding/.
    const file = kind.startsWith('capa-') ? resolve(outDir(kind.slice(5)), 'capa.png') : resolve(dir, `${kind}.png`);
    mkdirSync(resolve(file, '..'), { recursive: true });
    writeFileSync(file, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    console.log(`  ✔ ${file.slice(ROOT.length + 1)}`);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
