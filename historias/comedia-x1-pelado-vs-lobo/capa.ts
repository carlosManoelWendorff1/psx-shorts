import type { Capa } from '../../src/brand';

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
