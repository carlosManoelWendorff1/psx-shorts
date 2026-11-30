import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

// O catálogo (docs/CATALOGO.md) é a memória do projeto: tem que refletir o código.
test('docs/CATALOGO.md está em dia com o código (rode `npm run catalogo`)', () => {
  const root = resolve(import.meta.dirname, '..');
  expect(() => execFileSync(process.execPath, ['--import', 'tsx', 'scripts/catalogo.ts', '--check'], { cwd: root, stdio: 'pipe' })).not.toThrow();
}, 30_000);
