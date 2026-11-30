/**
 * Cria a pasta de um episódio novo com os modelos.
 *
 *   npm run novo -- arquivo-003-algum-nome
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT } from './lib/episode';

const id = process.argv[2];
if (!id || !/^[a-z0-9-]+$/.test(id)) {
  console.error('Uso: npm run novo -- <id-em-minusculas-com-hifens>');
  process.exit(1);
}
const dir = resolve(ROOT, 'historias', id);
if (existsSync(dir)) {
  console.error(`Já existe: historias/${id}`);
  process.exit(1);
}
mkdirSync(dir, { recursive: true });

writeFileSync(resolve(dir, 'roteiro.md'), `# ${id}

## Premissa


## Os dois lados
| | lado A | lado B |
|---|---|---|
| armas | | |
| força | | |
| fraqueza | | |

## Beats
| # | rótulo | o que aparece na tela | narração |
|---|---|---|---|
| 0 | gancho | | |

## O que o motor precisa (novos recursos)
Confira antes em docs/CATALOGO.md.
`);

writeFileSync(resolve(dir, 'episodio.ts'), `import { wide } from '../../src/engine/camera/macros';
import { defineEpisode } from '../../src/episodes/schema';

/** ${id}. Roteiro: historias/${id}/roteiro.md */
export default defineEpisode({
  id: '${id}',
  title: '${id}',
  world: { ground: 'grass' },
  entities: [],
  // Narrador padrão do canal: voz do Carlos (referência própria, fora do git), um pouco mais grave e 15% mais rápida.
  audio: { provider: 'local', voice: 'narrador', ref: 'vozes-proprias/narrador-carlos.wav', exaggeration: 0.5, fx: { pitch: -1.5, warmth: 4, tempo: 1.15 }, pad: 0.25 },
  beats: [
    {
      duration: 4,
      caption: 'Gancho: os números do confronto.',
      mood: 'epic',
      env: { night: 0, nv: 0, fog: 0, music: 0.45 },
      camera: { from: wide([0, 0, 0], { dist: 20, height: 6 }), to: wide([0, 0, 0], { dist: 14, height: 4 }) },
    },
  ],
});
`);

writeFileSync(resolve(dir, 'capa.ts'), `import type { Capa } from '../../src/brand';

/** Capa vertical (1080×1920): um quadro do próprio episódio + os textos do gancho. */
export default {
  top: ['X vs Y', 'LADO A × LADO B'],
  bottom: ['N DIAS', 'ONDE'],
  beat: {
    env: { night: 0.3, fog: -0.3 },
    actions: {},
    camera: { from: { pos: [10, 3, 10], look: [0, 1, 0], fov: 56 }, shake: 0 },
  },
} satisfies Capa;
`);

writeFileSync(resolve(dir, 'publicacao.md'), `# ${id}

## Título (escolha um)
1.

## Descrição


## Comentário fixado


## Hashtags
- **YouTube:**
- **TikTok / Reels:**
`);
console.log(`✔ historias/${id}/ criada (roteiro.md, episodio.ts, capa.ts, publicacao.md)`);
