import type { Capa } from '../../src/brand';

/** Capa: o canguru de luvas encarando o homem no ringue (por cima do ombro dele). */
export default {
  top: ['X1', 'HOMEM × CANGURU'],
  bottom: ['NO RINGUE', 'QUEM GANHA?'],
  beat: {
    env: { night: 1, nv: 0, fog: 0 },
    actions: { ringue: { cheer: 1 }, canguru: { pose: 'box' }, homem: { pose: 'guard' } },
    camera: { from: { look: [0.5, 1.2, 0], orbit: { dist: 6, yaw: -55, height: 1.2 }, fov: 42 }, shake: 0 },
  },
} satisfies Capa;
