/**
 * Exporta a identidade visual do canal em PNG: avatar, logo, banner e capa do piloto.
 *
 *   npm run brand            → out/branding/*.png
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { ROOT } from './lib/episode';
import { findChrome } from './lib/chrome';

// `npm run brand -- capa-002` exporta só as peças pedidas.
const KINDS = process.argv.slice(2).length ? process.argv.slice(2) : ['avatar', 'logo', 'banner', 'capa', 'capa-002'];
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
    const file = resolve(dir, `${kind}.png`);
    writeFileSync(file, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    console.log(`  ✔ out/branding/${kind}.png`);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
