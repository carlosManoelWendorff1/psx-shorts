import puppeteer, { type Page } from 'puppeteer-core';
import { createServer } from 'vite';
import { findChrome } from './chrome';
import { ROOT } from './episode';

/**
 * Sobe o Vite, abre o Chrome sem janela na página do episódio (`?render=1`) e espera o motor ficar pronto.
 * `query` vai junto na URL (ex.: `{ scale: '0.5' }`).
 */
export async function openStudio(id: string, query: Record<string, string> = {}): Promise<{ page: Page; close: () => Promise<void> }> {
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0 } });
  await server.listen();
  const address = server.httpServer?.address();
  const port = typeof address === 'object' && address ? address.port : 5173;
  const browser = await puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-background-timer-throttling'],
  });
  const close = async () => {
    await browser.close();
    await server.close();
  };
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error('[página]', (e as Error).message));
    page.on('console', (m) => m.type() === 'error' && console.error('[console]', m.text()));
    const qs = new URLSearchParams({ ep: id, render: '1', ...query });
    await page.goto(`http://localhost:${port}/?${qs}`);
    await page.waitForFunction(() => window.__studio?.isReady === true, { timeout: 120_000 });
    return { page, close };
  } catch (e) {
    await close();
    throw e;
  }
}

/** data URL → Buffer. */
export const dataUrlToBuffer = (url: string): Buffer => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
