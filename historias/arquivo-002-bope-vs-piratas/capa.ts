import type { Capa } from '../../src/brand';

/** Capa: os seis na praia, de costas, mirando o galeão em chamas na enseada. */
export default {
  top: ['6 vs 120', 'BOPE × PIRATAS DO CARIBE'],
  bottom: ['7 DIAS', 'NUMA ILHA'],
  beat: {
    env: { night: 0.55, fog: -0.2 },
    actions: {
      ...Object.fromEntries(['capitao', 'vigias', 'sentinelas', 'dormindo', 'remadores1', 'remadores2', 'desembarque', 'rendidos'].map((id) => [id, { hidden: true }])),
      galeao: { fire: 0.75, lanterns: true },
      opFinal: { hidden: false, poses: ['aim', 'crouchAim', 'aim', 'aim', 'crouchAim', 'aim'] },
    },
    camera: { from: { look: 'opFinal', orbit: { dist: 7, yaw: 145, height: 1.6 }, fov: 62 }, shake: 0 },
  },
} satisfies Capa;
