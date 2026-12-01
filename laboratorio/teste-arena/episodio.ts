import { detail, full, wide } from '../../src/engine/camera/macros';
import { defineEpisode } from '../../src/episodes/schema';

/** Laboratório: arena (coliseu e ringue), lutadores desarmados (civil, pelado, boxe), lobo, ganso e canguru. */
const quiet = { night: 0, nv: 0, fog: 0, music: 0 };
export default defineEpisode({
  id: 'teste-arena',
  title: 'teste-arena',
  world: { ground: 'grass', size: 200 },
  entities: [
    { id: 'coliseu', kind: 'arena', pos: [0, 0, 0], style: 'coliseu', size: 9 },
    { id: 'ringue', kind: 'arena', pos: [60, 0, 0], style: 'ringue', size: 3, crowd: 200 },
    { id: 'pelado', kind: 'squad', kit: 'pelado', pos: [-2, 0, 0], facing: Math.PI / 2, members: [[0, 0, 0]], look: { head: 1.5, helmet: 0, beard: 1 } },
    { id: 'civil', kind: 'squad', kit: 'civil', camo: '#3d8b4f', pos: [-2, 0, 4], facing: Math.PI / 2, members: [[0, 0, 0]], look: { head: 1.5, helmet: 1 } },
    { id: 'boxer', kind: 'squad', kit: 'boxe', camo: '#2e5f9e', pos: [59, 0.15, 0], facing: Math.PI / 2, members: [[0, 0, 0]], look: { head: 1.5, helmet: 0 } },
    { id: 'lobo', kind: 'bear', species: 'lobo', color: '#7d7a74', muzzle: '#d8d2c4', pos: [2, 0, 0], facing: -90 },
    { id: 'ganso', kind: 'critter', species: 'ganso', pos: [2, 0, 4], facing: -90 },
    { id: 'canguru', kind: 'critter', species: 'canguru', gloves: true, pos: [61, 0.15, 0], facing: -90 },
  ],
  audio: { provider: 'local', voice: 'narrador', ref: 'vozes-sinteticas/narrador-B-william.wav', music: false },
  beats: [
    { duration: 2, caption: 'coliseu', env: quiet, camera: { from: wide([0, 1, 2], { dist: 16, yaw: 200, height: 8 }) }, actions: { coliseu: { cheer: 1 } } },
    { duration: 2, caption: 'pelado guarda × lobo rosnando', env: quiet, camera: { from: wide([0, 1, 0], { dist: 6, yaw: 180, height: 1.5, fov: 45 }) }, actions: { pelado: { pose: 'guard' }, lobo: { pose: 'growl' } } },
    { duration: 2, caption: 'pelado de frente', env: quiet, camera: { from: full('pelado.m0', { side: 10 }) }, actions: { pelado: { pose: 'brawl' } } },
    { duration: 2, caption: 'lobo bote', env: quiet, camera: { from: detail('lobo.head', 1.8, { yaw: -60 }) }, actions: { lobo: { pose: 'bite' } } },
    { duration: 2, caption: 'grapple × lobo down', env: quiet, camera: { from: wide([0, 0.6, 0], { dist: 5, yaw: 160, height: 1.5 }) }, actions: { pelado: { pose: 'grapple' }, lobo: { pose: 'down' } } },
    { duration: 2, caption: 'civil × ganso hiss', env: quiet, camera: { from: wide([0, 0.8, 4], { dist: 5, yaw: 170, height: 1.2 }) }, actions: { civil: { pose: 'panic' }, ganso: { pose: 'hiss' } } },
    { duration: 2, caption: 'ganso close', env: quiet, camera: { from: detail('ganso.head', 0.9, { yaw: -70 }) }, actions: { ganso: { pose: 'peck' } } },
    { duration: 2, caption: 'ringue', env: { ...quiet, night: 1 }, camera: { from: wide([60, 1, 0], { dist: 12, yaw: 200, height: 5 }) }, actions: { ringue: { cheer: 1 }, boxer: { pose: 'guard' }, canguru: { pose: 'box' } } },
    { duration: 2, caption: 'boxer jab × canguru kick', env: { ...quiet, night: 1 }, camera: { from: wide([60, 1, 0], { dist: 5, yaw: 180, height: 1.3, fov: 45 }) }, actions: { boxer: { pose: 'jab' }, canguru: { pose: 'kick' } } },
    { duration: 2, caption: 'canguru close', env: { ...quiet, night: 1 }, camera: { from: detail('canguru.head', 1.2, { yaw: -70 }) }, actions: { canguru: { pose: 'flex' }, boxer: { pose: 'flex' } } },
  ],
});
