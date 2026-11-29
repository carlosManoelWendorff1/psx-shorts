/**
 * Faz o vídeo completo: narração → áudio → MP4.
 *
 *   npm run make -- <episodio> [--no-voice]
 */
import { spawnSync } from 'node:child_process';

const [id, ...rest] = process.argv.slice(2);
if (!id) {
  console.error('Uso: npm run make -- <episodio> [--no-voice]');
  process.exit(1);
}
const steps = [...(rest.includes('--no-voice') ? [] : [['voice', id]]), ['audio', id], ['render', id]];
for (const [script, arg] of steps) {
  console.log(`\n── ${script} ──`);
  const r = spawnSync(process.execPath, ['--import', 'tsx', `scripts/${script}.ts`, arg], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
