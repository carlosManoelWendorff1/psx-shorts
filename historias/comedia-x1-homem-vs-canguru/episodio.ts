import { detail, full, wide } from '../../src/engine/camera/macros';
import { defineEpisode } from '../../src/episodes/schema';

/**
 * COMÉDIA — X1: homem vs canguru no ringue (estilo filme de boxe). Roteiro: historias/comedia-x1-homem-vs-canguru/roteiro.md
 * Ringue de 6 m em (0, 0), lona a 0,14 m. Homem (corner azul) em (−1.2, 0) olhando para +x; canguru (vermelho) em (1.2, 0).
 * Noite (ginásio) com a luz forte do ringue.
 */
const gym = { night: 1, nv: 0, fog: 0 };
const L = 0.14;

export default defineEpisode({
  id: 'comedia-x1-homem-vs-canguru',
  title: 'X1: homem vs canguru',
  world: { ground: 'dirt', size: 120 },
  entities: [
    { id: 'ringue', kind: 'arena', pos: [0, 0, 0], style: 'ringue', size: 3, crowd: 220 },
    { id: 'homem', kind: 'squad', kit: 'boxe', camo: '#2e5f9e', pos: [-1.2, L, 0], facing: Math.PI / 2, members: [[0, 0, 0]], look: { head: 1.5 }, people: [{ skin: '#e3b68c', hair: '#5a3a1e', helmet: false, beard: false, mustache: false }] },
    { id: 'canguru', kind: 'critter', species: 'canguru', gloves: true, pos: [1.2, L, 0], facing: -90 },
  ],
  hud: { counters: [], vhs: true },
  hook: { title: 'X1', subtitle: 'HOMEM × CANGURU', tagline: 'NO RINGUE', duration: 3 },
  brand: { endCard: { duration: 3.5, prompt: 'QUEM VOCÊ COLOCA NO RINGUE?', hint: 'COMENTA AQUI' } },
  // Narrador padrão do canal: voz sintética dos Arquivos #001/#002, 15% mais rápida.
  audio: { provider: 'local', voice: 'narrador', ref: 'vozes-sinteticas/narrador-B-william.wav', exaggeration: 0.45, fx: { pitch: 0, warmth: 2, tempo: 1.15 }, pad: 0.3, ambience: 'none' },
  beats: [
    {
      duration: 3,
      label: 'X1',
      caption: 'Homem contra canguru. Ringue, luvas e sino.',
      mood: 'epic',
      score: 'epic',
      env: { ...gym, music: 0.4 },
      camera: { from: wide([0, 1, 0], { dist: 11, yaw: 140, height: 5, fov: 50 }), to: wide([0, 1, 0], { dist: 8, yaw: 125, height: 2.5, fov: 50 }) },
      actions: { ringue: { cheer: 1 }, homem: { pose: 'guard' }, canguru: { pose: 'idle' } },
    },
    {
      duration: 2.8,
      caption: 'No corner azul: o homem. Treinou três meses vendo filme de boxe.',
      mood: 'epic',
      env: gym,
      camera: { from: full('homem.m0', { side: 70 }), to: full('homem.m0', { side: 50 }) },
      actions: { homem: { pose: 'jab' }, ringue: { cheer: 0.7 } },
    },
    {
      duration: 2.8,
      caption: 'No corner vermelho: o canguru. Treinou a vida inteira, porque canguru briga assim mesmo.',
      mood: 'epic',
      env: gym,
      camera: { from: detail('canguru.head', 1.6, { yaw: -60 }), to: detail('canguru.head', 1.2, { yaw: -80 }) },
      actions: { canguru: { pose: 'box' }, ringue: { cheer: 0.7 } },
    },
    {
      duration: 2.6,
      label: 'ROUND 1',
      caption: 'Round um. O homem começa bem: jab, jab...',
      mood: 'urgent',
      score: 'action',
      env: { ...gym, music: 0.45 },
      camera: { from: wide([0, 1, 0], { dist: 6, yaw: 10, height: 1.4, fov: 46 }), to: wide([0, 1, 0], { dist: 5.5, yaw: -5, height: 1.3, fov: 46 }) },
      actions: { homem: { pose: 'jab', move: [0.5, 0] }, canguru: { pose: 'box' }, ringue: { cheer: 1 } },
      sfx: [{ at: 0, sound: 'bell', gain: 0.6 }, { at: 1.2, sound: 'punch', gain: 0.4 }, { at: 1.8, sound: 'punch', gain: 0.4 }],
    },
    {
      duration: 2,
      caption: 'Até o canguru lembrar que tem pernas.',
      mood: 'urgent',
      score: 'action',
      env: gym,
      camera: { from: wide([-3.5, 1.5, 0], { dist: 12, yaw: 8, height: 2, fov: 50 }), to: wide([-5.5, 1.5, 0], { dist: 12, yaw: 0, height: 2, fov: 50 }), shake: 0.05 },
      // Voadora: sai do ringue girando e cai na plateia.
      actions: { canguru: { pose: 'kick' }, homem: { pose: 'startled', launch: { to: [-9, 0], height: 3.5, spin: 1.5, time: 1.3 } }, ringue: { cheer: 1 } },
      sfx: [{ at: 0.35, sound: 'punch', gain: 1 }, { at: 0.5, sound: 'impact', gain: 0.6 }],
    },
    {
      duration: 2.4,
      caption: 'Dois pés, com o peso todo apoiado no rabo.',
      mood: 'tense',
      env: gym,
      camera: { from: wide([0.6, 0.9, 0], { dist: 6, yaw: -20, height: 0.8, fov: 46 }), to: wide([0.6, 0.9, 0], { dist: 5.2, yaw: -35, height: 0.6, fov: 46 }) },
      actions: { canguru: { pose: 'kick' }, homem: { pose: 'deathBack' }, ringue: { cheer: 1 } },
      sfx: [{ at: 0.4, sound: 'punch', gain: 0.6 }, { at: 1.6, sound: 'punch', gain: 0.6 }],
    },
    {
      duration: 2.8,
      label: 'ROUND 2',
      caption: 'Round dois. Ele volta com a música do treino na cabeça.',
      mood: 'epic',
      score: 'epic',
      env: { ...gym, music: 0.55 },
      camera: { from: wide([-5, 1, 0], { dist: 11, yaw: 15, height: 2, fov: 50 }), to: wide([-1.5, 1, 0], { dist: 6, yaw: 20, height: 1.4, fov: 48 }) },
      actions: { homem: { pose: 'run', move: [8.5, 0], face: 90 }, canguru: { pose: 'box' }, ringue: { cheer: 1 } },
      sfx: [{ at: 0, sound: 'bell', gain: 0.6 }],
    },
    {
      duration: 1.8,
      caption: 'E sai voando de novo. Dessa vez, pra fileira de trás.',
      mood: 'urgent',
      score: 'action',
      env: gym,
      camera: { from: wide([-4, 2.5, 1], { dist: 15, yaw: 20, height: 4, fov: 52 }), to: wide([-8, 2.5, 1.5], { dist: 15, yaw: 10, height: 4, fov: 52 }), shake: 0.06 },
      // Segunda voadora, mais forte: vai parar lá no fundo da plateia.
      actions: { canguru: { pose: 'kick' }, homem: { pose: 'startled', launch: { to: [-12, 2], height: 6, spin: 3, time: 1.6 } }, ringue: { cheer: 1 } },
      sfx: [{ at: 0.35, sound: 'punch', gain: 1 }, { at: 0.5, sound: 'impact', gain: 0.6 }],
    },
    {
      duration: 2.8,
      label: 'RESULTADO',
      caption: 'Nocaute. O canguru vence por pontos, chutes e humilhação.',
      mood: 'epic',
      score: 'epic',
      env: { ...gym, music: 0.45 },
      checkpoint: true,
      camera: { from: detail('canguru.head', 2.2, { yaw: 20 }), to: detail('canguru.head', 1.6, { yaw: 5 }) },
      actions: { canguru: { pose: 'flex', face: 0 }, homem: { pose: 'deathBack' }, ringue: { cheer: 1 } },
      sfx: [{ at: 0.2, sound: 'bell', gain: 0.5 }],
    },
    {
      duration: 3.4,
      caption: 'Comenta: quem você coloca no ringue contra o canguru?',
      mood: 'calm',
      score: 'calm',
      env: gym,
      camera: { from: wide([0, 1, 0], { dist: 6, yaw: 30, height: 3, fov: 48 }), to: wide([0, 1, 0], { dist: 11, yaw: 45, height: 6, fov: 50 }) },
      actions: { canguru: { pose: 'flex' }, homem: { pose: 'deathBack' }, ringue: { cheer: 0.8 } },
    },
  ],
});
