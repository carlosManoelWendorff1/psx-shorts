import type { Capa } from '../../src/brand';

/** Capa: o urso de pé, rugindo, visto de baixo (contra-plongée), com a boca aberta. */
export default {
  top: ['100 vs 1', 'HOMENS × URSO-PARDO'],
  bottom: ['QUEM GANHA?', 'DESARMADOS vs 400 KG'],
  beat: {
    env: { night: 0, nv: 0, fog: -0.3 },
    actions: { urso: { pose: 'roar' }, homens: { pose: 'cheer' } },
    camera: { from: { look: 'urso.head', orbit: { dist: 6.2, yaw: 12, height: 0.4 }, fov: 56 }, shake: 0 },
  },
} satisfies Capa;
