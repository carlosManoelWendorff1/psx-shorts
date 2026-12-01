import type { Capa } from '../../src/brand';

/** Capa: por trás do homem em guarda, sozinho, encarando a horda de gansos sibilando. */
export default {
  top: ['1 vs 100', 'HOMEM × GANSOS'],
  bottom: ['PARECIA FÁCIL', 'QUEM GANHA?'],
  beat: {
    env: { night: 0, nv: 0, fog: 0 },
    actions: { arena: { cheer: 1 }, homem: { pose: 'guard' }, gansos: { look: [0, -3], hiss: true } },
    camera: { from: { look: [0, 1.1, 2], orbit: { dist: 11, yaw: 184, height: 1.6 }, fov: 46 }, shake: 0, avoid: false },
  },
} satisfies Capa;
