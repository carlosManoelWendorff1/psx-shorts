/**
 * Monta o pacote de publicação de um episódio em out/<id>/: vídeo, capa e textos, prontos para postar.
 *
 *   npm run pacote -- <id>
 *
 * Usa o que já existe (não renderiza): out/<id>/video.mp4 (npm run make), out/<id>/capa.png
 * (npm run brand -- capa-<id>) e historias/<id>/publicacao.md. Avisa o que estiver faltando.
 */
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { episodeDir, outDir, ROOT } from './lib/episode';

const id = process.argv[2];
if (!id) {
  console.error('Uso: npm run pacote -- <id>');
  process.exit(1);
}
const dir = outDir(id);
mkdirSync(dir, { recursive: true });
const src = episodeDir(id);
const items: [string, string, string][] = [
  ['vídeo', resolve(dir, 'video.mp4'), `npm run make -- ${id}`],
  ['capa', resolve(dir, 'capa.png'), `npm run brand -- capa-${id}`],
];
const pub = resolve(src, 'publicacao.md');
if (existsSync(pub)) copyFileSync(pub, resolve(dir, 'publicacao.md'));
items.push(['textos', resolve(dir, 'publicacao.md'), `escreva ${relative(ROOT, pub)}`]);

let missing = 0;
console.log(`Pacote de ${id} → ${dir}`);
for (const [name, file, how] of items) {
  if (existsSync(file)) console.log(`  ✔ ${name}: ${file.slice(dir.length + 1)} (${(statSync(file).size / 1e6).toFixed(1)} MB)`);
  else {
    missing++;
    console.log(`  ✖ ${name} faltando → ${how}`);
  }
}
process.exit(missing ? 1 : 0);
