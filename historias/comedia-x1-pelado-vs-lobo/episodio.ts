import { detail, full, medium, overShoulder, wide } from '../../src/engine/camera/macros';
import { defineEpisode } from '../../src/episodes/schema';

/**
 * COMÉDIA — X1: homem pelado vs lobo, numa arena fechada. Roteiro: historias/comedia-x1-pelado-vs-lobo/roteiro.md
 * Mapa: coliseu de raio 9 centrado em (0, 0). Homem começa em (−3, 0) olhando para +x; lobo em (3, 0) olhando para −x.
 */
const day = { night: 0, nv: 0, fog: 0 };

export default defineEpisode({
  id: 'comedia-x1-pelado-vs-lobo',
  title: 'X1: homem pelado vs lobo',
  world: { ground: 'grass', size: 220, trees: { count: 60, area: [-90, 90, -90, 90], clear: [[-25, 25, -25, 25]] } },
  entities: [
    { id: 'arena', kind: 'arena', pos: [0, 0, 0], style: 'coliseu', size: 9, crowd: 180 },
    { id: 'homem', kind: 'squad', kit: 'pelado', pos: [-3, 0, 0], facing: Math.PI / 2, members: [[0, 0, 0]], look: { head: 1.5, beard: 1, mustache: 1 }, people: [{ skin: '#e3b68c', hair: '#3b2616', helmet: false }] },
    { id: 'lobo', kind: 'bear', species: 'lobo', color: '#7d7a74', muzzle: '#d8d2c4', pos: [3, 0, 0], facing: -90 },
  ],
  hud: { counters: [], vhs: true },
  hook: { title: 'X1', subtitle: 'HOMEM PELADO × LOBO', tagline: 'ARENA FECHADA', duration: 3 },
  brand: { endCard: { duration: 3.5, prompt: 'E CONTRA UM GANSO?', hint: 'COMENTA QUEM GANHA' } },
  // Narrador padrão do canal: voz sintética dos Arquivos #001/#002, 15% mais rápida.
  audio: { provider: 'local', voice: 'narrador', ref: 'vozes-sinteticas/narrador-B-william.wav', exaggeration: 0.45, fx: { pitch: 0, warmth: 2, tempo: 1.15 }, pad: 0.3, ambience: 'none' },
  beats: [
    {
      duration: 3,
      label: 'X1',
      caption: 'Um homem pelado contra um lobo. Arena fechada, sem saída.',
      mood: 'epic',
      env: { ...day, music: 0.35 },
      camera: { from: wide([0, 1, 0], { dist: 14, yaw: 125, height: 6, fov: 50 }), to: wide([0, 1, 0], { dist: 11, yaw: 115, height: 3, fov: 50 }) },
      actions: { arena: { cheer: 0.8 }, homem: { pose: 'guard' }, lobo: { pose: 'growl' } },
    },
    {
      duration: 2.4,
      caption: 'Nenhum dos dois pode fugir. E os dois querem briga.',
      mood: 'tense',
      env: day,
      camera: { from: overShoulder('homem.m0', 'lobo.head', { dist: 3.4, side: 1.3, height: 0.7, fov: 44 }), to: overShoulder('homem.m0', 'lobo.head', { dist: 3, side: 1.2, height: 0.6, fov: 40 }) },
      actions: { arena: { cheer: 0.5 }, homem: { pose: 'guard' }, lobo: { pose: 'growl' } },
    },
    {
      duration: 2.4,
      caption: 'O lobo: quarenta quilos e uma mordida que quebra osso.',
      mood: 'tense',
      env: day,
      camera: { from: detail('lobo.head', 1.6, { yaw: -70 }), to: detail('lobo.head', 1.2, { yaw: -85 }) },
      actions: { lobo: { pose: 'walk', move: [-3.3, -0.25] } },
      sfx: [{ at: 0.3, sound: 'roar', gain: 0.35 }],
    },
    {
      duration: 2.4,
      caption: 'O homem: oitenta quilos, nenhuma roupa e muita confiança.',
      mood: 'calm',
      env: day,
      camera: { from: full('homem.m0', { side: 15 }), to: medium('homem.m0', { side: 5 }) },
      actions: { homem: { pose: 'flex' }, arena: { cheer: 1 } },
    },
    {
      duration: 2.2,
      label: 'ROUND 1',
      caption: 'Rodada um: o lobo crava os dentes no braço.',
      mood: 'urgent',
      score: 'action',
      env: { ...day, music: 0.45 },
      camera: { from: wide([-2.7, 1, 0], { dist: 5.5, yaw: 60, height: 1.4, fov: 46 }), to: wide([-2.7, 1, 0], { dist: 4.8, yaw: 50, height: 1.2, fov: 44 }), shake: 0.04 },
      // O homem estica o braço para socar e o lobo morde e não solta.
      actions: { lobo: { pose: 'roar', move: [-1.5, 0], face: -90 }, homem: { pose: 'bitten' } },
      sfx: [0.4, 1.2, 2].map((at) => ({ at, sound: 'punch' as const, gain: 0.5 })),
    },
    {
      duration: 3.2,
      caption: 'E o homem descobre que correr pelado em círculo não é estratégia.',
      mood: 'urgent',
      score: 'action',
      env: day,
      camera: { from: wide([-3, 1, 3], { dist: 13, yaw: 150, height: 6, fov: 50 }), to: wide([-4, 1, 4], { dist: 12, yaw: 120, height: 6, fov: 50 }) },
      actions: { homem: { pose: 'panic', move: [-3, 5] }, lobo: { pose: 'run', move: [-2.4, 4.2] }, arena: { cheer: 1 } },
    },
    {
      duration: 2.2,
      label: 'ROUND 2',
      caption: 'Rodada dois: ele usa a única vantagem que tem.',
      mood: 'tense',
      score: 'tension',
      env: day,
      camera: { from: wide([-5.3, 1, 4.6], { dist: 7, yaw: 230, height: 1.6, fov: 46 }), to: wide([-5.3, 1, 4.6], { dist: 6, yaw: 215, height: 1.4, fov: 44 }) },
      actions: { homem: { pose: 'guard', face: 120 }, lobo: { pose: 'growl', face: -60 } },
    },
    {
      duration: 1.6,
      caption: 'O peso.',
      mood: 'epic',
      score: 'action',
      env: day,
      camera: { from: wide([-4.6, 0.6, 4.4], { dist: 5, yaw: 210, height: 1.6, fov: 48 }), shake: 0.06 },
      actions: { homem: { pose: 'grapple', move: [1.1, -0.5] }, lobo: { pose: 'down' }, arena: { cheer: 1 } },
      sfx: [{ at: 0.15, sound: 'punch', gain: 0.9 }, { at: 0.25, sound: 'impact', gain: 0.6 }],
    },
    {
      duration: 2.6,
      caption: 'Oitenta quilos de homem pelado em cima de um lobo.',
      mood: 'epic',
      env: day,
      camera: { from: wide([-4.6, 0.5, 4.4], { dist: 4, yaw: 120, height: 1.2, fov: 44 }), to: wide([-4.6, 0.5, 4.4], { dist: 3.6, yaw: 100, height: 1.6, fov: 44 }) },
      actions: { homem: { pose: 'grapple' }, lobo: { pose: 'down' }, arena: { cheer: 1 } },
    },
    {
      duration: 2.4,
      label: 'RESULTADO',
      caption: 'O homem vence.',
      mood: 'epic',
      score: 'epic',
      env: { ...day, music: 0.45 },
      checkpoint: true,
      camera: { from: { look: 'homem.m0', orbit: { dist: 5, yaw: 25, height: 0.3 }, fov: 44 }, to: { look: 'homem.m0', orbit: { dist: 4.4, yaw: 10, height: 0.1 }, fov: 44 } },
      actions: { homem: { pose: 'flex', move: [-0.8, 0.6], face: 0 }, lobo: { pose: 'down' }, arena: { cheer: 1 } },
    },
    {
      duration: 3.2,
      caption: 'Mas vai passar um mês explicando pro médico onde foi a mordida.',
      mood: 'calm',
      score: 'calm',
      env: { ...day, music: 0.3 },
      camera: { from: { look: 'homem.m0.head', orbit: { dist: 3, yaw: 15, height: 0 }, fov: 40 }, to: { look: 'homem.m0.head', orbit: { dist: 2.4, yaw: 5, height: 0 }, fov: 38 } },
      actions: { homem: { pose: 'idle' }, lobo: { pose: 'down' }, arena: { cheer: 0.3 } },
    },
    {
      duration: 3.6,
      caption: 'Próximo confronto: homem contra ganso. Esse ele não ganha.',
      mood: 'calm',
      score: 'calm',
      env: day,
      camera: { from: wide([-4, 1, 4], { dist: 9, yaw: 160, height: 5, fov: 48 }), to: wide([-4, 1, 4], { dist: 15, yaw: 175, height: 9, fov: 50 }) },
      actions: { homem: { pose: 'flex' }, lobo: { pose: 'down' }, arena: { cheer: 0.8 } },
    },
  ],
});
