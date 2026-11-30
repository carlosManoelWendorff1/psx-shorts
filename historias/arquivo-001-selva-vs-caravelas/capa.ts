import type { Capa } from '../../src/brand';

/** Capa: os cinco deitados na mata, um no binóculo, de costas para a câmera. */
export default {
  top: ['5 vs 200', 'GUERREIROS DE SELVA × PORTUGUESES'],
  bottom: ['30 DIAS', 'NA AMAZÔNIA'],
  beat: {
    env: { night: 0.3, fog: -0.3 },
    actions: {
      pt: { hidden: true },
      patrulha: { hidden: true },
      acampamento: { built: 1 },
      guardas: { torches: true },
      sentinela: { torches: true },
      selva: { poses: ['proneAim', 'proneBinoculars', 'proneAim', 'proneAim', 'proneAim'], face: 40 },
    },
    camera: { from: { look: 'selva', orbit: { dist: 5.5, yaw: 220, height: 2.4 }, fov: 56 }, shake: 0 },
  },
} satisfies Capa;
