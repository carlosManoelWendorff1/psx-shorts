import { full, wide } from '../../src/engine/camera/macros';
import { defineEpisode } from '../../src/episodes/schema';

/**
 * Episódio de teste do COMBATE (frente 7): tiro mirado, bala saindo do cano, 1 tiro → 1 queda, reações.
 * De dia, campo aberto. Três soldados (esquadrão `sq`) contra seis portugueses (`pt`) a ~16 m.
 *   1. um português ergue o arcabuz, atira (clarão + fumaça) e faz a recarga lenta;
 *   2. câmera de lado: o esquadrão derruba três, um a um (a arma gira para cada alvo);
 *   3. por cima do ombro: mais dois, com supressor (risco mais apagado);
 *   4. os corpos caídos (cada um para longe do atirador).
 */
export default defineEpisode({
  id: 'teste-combate',
  title: 'Teste de combate',
  world: { ground: 'grass', fogNear: 60, fogFar: 220, skyDay: '#9fb0b8', light: 1 },
  entities: [
    {
      id: 'pt', kind: 'army', unit: 'conquistador', cols: 1, rows: 1, front: [0, 0, 0], yaw: Math.PI,
      tabard: '#7a1a1a', trim: '#d4b04a', torchEvery: 99,
      look: { head: 1.5, mustache: 0.8, beard: 0.4, helmet: 0.7 },
      spots: [[-4, 16, 180], [0, 18, 180], [4, 16, 175], [7.5, 19, 190], [-7.5, 19, 170], [2, 22, 180]],
    },
    {
      id: 'sq',
      kind: 'squad',
      pos: [0, 0, 0],
      facing: 0,
      camo: '#3f5a2a',
      members: [[-2, 0, 0], [0, 0, -0.6], [2, 0, 0]],
      look: { head: 1.4 },
      people: [
        { helmet: true, facePaint: true },
        { helmet: false, facePaint: true, mustache: true },
        { helmet: true, facePaint: true },
      ],
    },
  ],
  beats: [
    {
      duration: 2.5,
      caption: 'Três contra seis',
      narration: '',
      actions: { sq: { pose: 'crouch' }, pt: { pose: 'idle' } },
      camera: { from: { pos: [-9, 4, -6], look: [0, 1, 10], fov: 55 }, to: { pos: [-8, 3.5, -5], look: [0, 1, 10], fov: 55 } },
    },
    {
      duration: 10,
      caption: 'Arcabuz: um tiro, fumaça e a recarga lenta',
      narration: '',
      actions: { sq: { pose: 'crouch' }, pt: { pose: 'idle', firing: true, target: 'sq.m1', shooters: [1], delay: 1.6 } },
      // De lado, à frente do arcabuzeiro: boca do cano, clarão e a fumaça saindo na direção do tiro.
      camera: { from: { pos: [4.6, 1.6, 14.6], look: [0, 1.25, 16.8], fov: 50 }, to: { pos: [4.2, 1.7, 15.4], look: [0, 1.2, 17.6], fov: 50 } },
    },
    {
      duration: 6,
      caption: 'Tiro mirado: 1 tiro, 1 queda',
      narration: '',
      actions: { sq: { pose: 'aim', engage: 'pt', kills: 3, cadence: 1.4, shooters: [0] }, pt: { pose: 'idle' } },
      // De lado e um pouco atrás do atirador da esquerda: arma em primeiro plano, alvos ao fundo (cabe no quadro vertical).
      camera: { from: { pos: [-1.4, 1.9, -2.7], look: [0, 1.1, 14], fov: 64 }, to: { pos: [-1.45, 1.92, -2.65], look: [0.2, 1.1, 14], fov: 64 }, avoid: false },
    },
    {
      duration: 5,
      caption: 'Com supressor',
      narration: '',
      actions: { sq: { pose: 'crouchAim', engage: 'pt', kills: 2, silent: true, shooters: [1], cadence: 1.4 }, pt: { pose: 'idle' } },
      // Por cima do ombro direito do atirador do meio.
      camera: { from: { pos: [0.5, 1.35, -2.4], look: [2.5, 0.9, 16], fov: 55 }, to: { pos: [0.45, 1.33, -2.3], look: [3, 0.9, 16], fov: 55 }, avoid: false },
    },
    {
      duration: 3.5,
      caption: 'Cada um cai para longe do tiro',
      narration: '',
      actions: { sq: { pose: 'crouch' }, pt: { pose: 'idle' } },
      camera: { from: full('pt.u1', { side: 120, tilt: 30, fov: 50 }), to: wide([0, 0.5, 17], { dist: 12, yaw: 140, height: 7, fov: 50 }) },
    },
  ],
});
