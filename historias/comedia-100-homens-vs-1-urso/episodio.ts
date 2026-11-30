import { closeup, crane, detail, medium, wide } from '../../src/engine/camera/macros';
import { defineEpisode } from '../../src/episodes/schema';

/**
 * COMÉDIA — 100 homens desarmados vs 1 urso-pardo. Roteiro: historias/comedia-100-homens-vs-1-urso/roteiro.md
 *
 * Mapa (x, z): campo aberto com pinheiros em volta. Urso em (0, 0) olhando para +z.
 * Multidão (10 × 10) de z = 38 para trás até ~26, olhando para −z (para o urso).
 * Na carga, todo mundo para em z ≈ 3–7 (`stopAt`) e a patada (`fling`) sai de (0, 2.5).
 */

const PAW: [number, number] = [0, 2.5];

export default defineEpisode({
  id: 'comedia-100-homens-vs-1-urso',
  title: '100 homens vs 1 urso',
  world: {
    ground: 'grass',
    skyDay: '#9fb6c2',
    hills: [
      { pos: [-70, 0, -60], radius: 45, height: 12 },
      { pos: [80, 0, -40], radius: 50, height: 16 },
      { pos: [10, 0, -110], radius: 60, height: 20 },
    ],
    trees: { count: 110, area: [-95, 95, -95, 110], clear: [[-32, 32, -26, 75]] },
  },
  entities: [
    { id: 'urso', kind: 'bear', pos: [0, 0, 0], facing: 0 },
    {
      id: 'homens',
      kind: 'army',
      unit: 'civil',
      cols: 10,
      rows: 10,
      spacing: 1.3,
      front: [0, 0, 38],
      yaw: Math.PI,
      torchEvery: 999,
      gore: false,
      look: { head: 1.5, helmet: 0.4, beard: 0.3, mustache: 0.35, height: [0.9, 1.1], build: [0.9, 1.3] },
    },
  ],
  hud: { counters: ['DE PÉ {homens.alive}', 'URSO 1'], vhs: true },
  hook: { title: '100 vs 1', subtitle: 'HOMENS DESARMADOS × URSO-PARDO', duration: 3 },
  brand: { endCard: { duration: 3.5, prompt: 'E SE ELES ESTIVESSEM ARMADOS?', hint: 'COMENTA QUEM GANHA' } },
  // Narrador padrão do canal: voz do Carlos (referência própria, fora do git), um pouco mais grave e 15% mais rápida.
  audio: { provider: 'local', voice: 'narrador', ref: 'vozes-proprias/narrador-carlos.wav', exaggeration: 0.5, fx: { pitch: -1.5, warmth: 4, tempo: 1.15 }, pad: 0.3, ambience: 'field' },
  beats: [
    // 0 · gancho
    {
      duration: 3,
      label: '100 vs 1',
      caption: 'Cem homens desarmados contra um urso-pardo.',
      mood: 'epic',
      env: { night: 0, nv: 0, fog: 0, music: 0.35 },
      camera: { from: wide([0, 1, 12], { dist: 24, yaw: 168, height: 6, fov: 52 }), to: wide([0, 1, 12], { dist: 20, yaw: 158, height: 5, fov: 52 }) },
      actions: { homens: { pose: 'idle' }, urso: { pose: 'idle' } },
    },
    // 1 · os homens
    {
      duration: 2.2,
      caption: 'Sem arma, sem plano, só coragem.',
      mood: 'epic',
      env: { night: 0, nv: 0, fog: 0 },
      camera: { from: medium('homens.hero', { side: 10, fov: 44 }), to: medium('homens.hero', { side: -15, fov: 40 }) },
      actions: { homens: { pose: 'cheer', stagger: 0.5 } },
    },
    // 2 · o urso
    {
      duration: 2.2,
      caption: 'Do outro lado: quatrocentos quilos de urso.',
      mood: 'tense',
      env: { night: 0, nv: 0, fog: 0 },
      camera: { from: detail('urso.head', 2.4, { yaw: 25 }), to: detail('urso.head', 1.8, { yaw: 10 }) },
      actions: { homens: { pose: 'idle' }, urso: { pose: 'idle' } },
    },
    // 3 · a garra
    {
      duration: 1.8,
      caption: 'Garra de dez centímetros.',
      mood: 'tense',
      env: { night: 0, nv: 0, fog: 0 },
      camera: { from: detail('urso.paw', 2.2, { yaw: 35, tilt: 12 }), to: detail('urso.paw', 1.6, { yaw: 20, tilt: 10 }) },
      actions: { urso: { pose: 'idle' } },
    },
    // 4 · de pé
    {
      duration: 2.6,
      caption: 'E de pé, passa dos dois metros.',
      mood: 'tense',
      env: { night: 0, nv: 0, fog: 0 },
      camera: { from: { look: 'urso.head', fov: 40, orbit: { dist: 7, yaw: 20, height: 0.3 } }, to: { look: 'urso.head', fov: 46, orbit: { dist: 6, yaw: 10, height: 0.2 } }, shake: 0.03 },
      actions: { urso: { pose: 'roar' } },
      sfx: [{ at: 0.5, sound: 'roar', gain: 0.9 }],
    },
    // 5 · o plano
    {
      duration: 1.8,
      caption: 'O plano dos homens é simples:',
      mood: 'calm',
      env: { night: 0, nv: 0, fog: 0 },
      camera: { from: closeup('homens.hero', { side: 20, shot: 'head' }), to: closeup('homens.hero', { side: 5, shot: 'face' }) },
      actions: { homens: { pose: 'cheer', stagger: 0.4 }, urso: { pose: 'idle' } },
    },
    // 6 · a carga
    {
      duration: 3,
      caption: 'todo mundo corre junto e derruba o urso.',
      mood: 'urgent',
      score: 'action',
      env: { night: 0, nv: 0, fog: 0, music: 0.45 },
      camera: { from: wide([0, 1, 22], { dist: 26, yaw: 120, height: 5, fov: 48 }), to: wide([0, 1, 10], { dist: 22, yaw: 105, height: 5, fov: 48 }) },
      actions: { homens: { speed: -7, stopAt: 3, pose: 'run' }, urso: { pose: 'idle' } },
    },
    // 7 · os dez primeiros
    {
      duration: 3.4,
      caption: 'Os dez primeiros descobrem que o plano tinha um problema.',
      mood: 'urgent',
      score: 'action',
      env: { night: 0, nv: 0, fog: 0 },
      camera: { from: wide([0, 2, 6], { dist: 20, yaw: 82, height: 4, fov: 50 }), to: wide([0, 3, 8], { dist: 24, yaw: 75, height: 5, fov: 52 }), shake: 0.04 },
      actions: { homens: { speed: -5, stopAt: 3, fling: { from: PAW, rate: 3.2, reach: 9 } }, urso: { pose: 'swipe' } },
      sfx: [0.3, 0.6, 1, 1.3, 1.7, 2, 2.3, 2.7, 3].map((at) => ({ at, sound: 'punch' as const, gain: 0.7 })),
    },
    // 8 · os dez seguintes
    {
      duration: 3,
      caption: 'Os dez seguintes descobrem o mesmo problema.',
      mood: 'urgent',
      score: 'action',
      env: { night: 0, nv: 0, fog: 0 },
      camera: { from: { look: [0, 2, 6], fov: 52, orbit: { dist: 16, yaw: -150, height: 3 } }, to: { look: [0, 3, 8], fov: 56, orbit: { dist: 18, yaw: -135, height: 4 } }, shake: 0.04 },
      actions: { homens: { speed: -5, stopAt: 3, fling: { from: PAW, rate: 3.4, reach: 9 } }, urso: { pose: 'swipe' } },
      sfx: [0.2, 0.5, 0.8, 1.1, 1.4, 1.7, 2, 2.3, 2.6].map((at) => ({ at, sound: 'punch' as const, gain: 0.7 })),
    },
    // 9 · a regra de ouro
    {
      duration: 2.2,
      caption: 'Até que alguém lembra a regra de ouro:',
      mood: 'calm',
      score: 'tension',
      env: { night: 0, nv: 0, fog: 0, music: 0.3 },
      camera: { from: { look: 'homens.hero.head', fov: 34, orbit: { dist: 4, yaw: 30, height: 0.6 } }, to: { look: 'homens.hero.head', fov: 30, orbit: { dist: 3.6, yaw: 15, height: 0.5 } }, avoid: false },
      actions: { homens: { pose: 'startled' }, urso: { pose: 'roar' } },
      sfx: [{ at: 0.2, sound: 'roar', gain: 0.8 }],
    },
    // 10 · fuga
    {
      duration: 4.2,
      caption: 'não precisa correr mais que o urso. Só mais que o cara do lado.',
      mood: 'urgent',
      score: 'action',
      env: { night: 0, nv: 0, fog: 0, music: 0.45 },
      camera: { from: wide([0, 1, 14], { dist: 30, yaw: 60, height: 10, fov: 50 }), to: wide([0, 1, 22], { dist: 40, yaw: 45, height: 14, fov: 50 }) },
      actions: { homens: { speed: 7, pose: 'run' }, urso: { move: [0, 4] } },
      sfx: [{ at: 0.1, sound: 'whoosh', gain: 0.5 }],
    },
    // 11 · resultado
    {
      duration: 2.6,
      label: 'RESULTADO',
      caption: 'Na matemática, cem homens vencem um urso.',
      mood: 'calm',
      score: 'calm',
      env: { night: 0, nv: 0, fog: 0, music: 0.35 },
      checkpoint: true,
      camera: { from: wide([0, 1, 8], { dist: 22, yaw: 150, height: 9, fov: 48 }), to: wide([0, 1, 8], { dist: 18, yaw: 165, height: 7, fov: 46 }) },
      actions: { homens: { speed: 0, pose: 'idle' }, urso: { pose: 'sit' } },
    },
    // 12 · por desistência
    {
      duration: 2.6,
      caption: 'Na prática, o urso venceu por desistência.',
      mood: 'calm',
      score: 'calm',
      env: { night: 0, nv: 0, fog: 0 },
      camera: crane('urso', { yaw: 20, startDist: 6, endDist: 16, endHeight: 9 }),
      actions: { urso: { pose: 'sit' } },
    },
    // 13 · próximo
    {
      duration: 4.4,
      caption: 'Semana que vem: cem homens armados. Comenta aí quem ganha.',
      mood: 'calm',
      score: 'calm',
      env: { night: 0, nv: 0, fog: 0 },
      camera: { from: detail('urso.head', 2.2, { yaw: 30 }), to: detail('urso.head', 1.7, { yaw: 15 }) },
      actions: { urso: { pose: 'sit' } },
    },
  ],
});
