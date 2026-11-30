import { defineEpisode, type Vec3 } from '../../src/episodes/schema';

/**
 * Teste dos personagens do Arquivo #002: piratas (traços sorteados: tricórnio/bandana, barba,
 * tapa-olho, brinco) e operadores táticos (farda preta, capacete com visão noturna, supressor).
 */
const PIR_POSES = ['idle', 'aim', 'reload', 'cheer', 'surrender', 'row'];
const OP_POSES = ['idle', 'aim', 'stack', 'crouchAim', 'climb', 'swim', 'signalStop'];

const cam = (look: string, yaw = 150, dist = 3.4, height = 0.5, fov = 40) => ({ from: { look, orbit: { dist, yaw, height }, fov } });

export default defineEpisode({
  id: 'teste-personagens',
  title: 'Teste de personagens (Arquivo #002)',
  world: { ground: 'sand', fogNear: 60, fogFar: 200, skyDay: '#9fc4d8' },
  entities: [
    {
      id: 'pir', kind: 'army', unit: 'pirate', cols: 1, rows: 1, front: [0, 0, 0], yaw: 0,
      tabard: '#5b2a1a', trim: '#a3241f', torchEvery: 99,
      look: { head: 1.5, beard: 0.55, mustache: 0.6, helmet: 0.55, patch: 0.35, earring: 0.5 },
      spots: [[0, 0, 0], [4, 0, 0], [8, 0, 0], [12, 0, 0], [16, 0, 0], [20, 0, 0]],
    },
    {
      id: 'op', kind: 'squad', kit: 'tatico', pos: [0, 0, 20], facing: 0,
      members: OP_POSES.map((_, i) => [i * 4, 0, 0] as Vec3),
      look: { head: 1.45, beard: 0.2, mustache: 0.3 },
    },
  ],
  beats: [
    // Rostos dos piratas (traços variados).
    ...[0, 1, 2, 3, 4, 5].map((i) => ({
      duration: 1.2, caption: `pirata ${i}`, narration: '',
      actions: { pir: { pose: 'idle' } },
      camera: cam(`pir.u${i}.head`, 0, 2.6, 0.1, 32),
    })),
    // Poses dos piratas (todos na mesma pose).
    ...PIR_POSES.map((pose) => ({
      duration: pose === 'reload' ? 3 : 1.4, caption: `pirata: ${pose}`, narration: '',
      actions: { pir: { pose } },
      camera: cam('pir.u1', 140, 4.2, 0.6, 40),
    })),
    // Operadores: rosto e cada pose.
    { duration: 1.4, caption: 'operador (rosto)', narration: '', actions: { op: { poses: OP_POSES } }, camera: cam('op.m0.head', 0, 2.6, 0.1, 32) },
    { duration: 1.4, caption: 'operador (arma)', narration: '', actions: { op: { poses: OP_POSES } }, camera: cam('op.m1.weapon', 230, 2.2, 0.3, 34) },
    ...OP_POSES.map((pose, i) => ({
      duration: 1.4, caption: `operador: ${pose}`, narration: '',
      actions: { op: { poses: OP_POSES } },
      camera: cam(`op.m${i}`, 140, 4.0, 0.6, 40),
    })),
  ],
});
