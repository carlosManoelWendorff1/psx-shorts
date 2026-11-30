import { defineEpisode, type Vec3 } from '../../src/episodes/schema';

/**
 * Episódio de teste do terreno (E7/E8): cova de estacas sendo cavada, tapada e cedendo; buraco da fogueira
 * dakota com túnel de ar; cratera de explosão; esquadrão passando no meio das samambaias; entrando no rio.
 * Sem narração. Render: `npm run render -- teste-terreno --out out/teste-terreno.mp4`.
 */
const CRATER: Vec3 = [-6, 0, -5];

export default defineEpisode({
  id: 'teste-terreno',
  title: 'Teste de terreno e buracos',
  world: {
    ground: 'dirt',
    skyDay: '#8a9a88',
    fogNear: 25,
    fogFar: 110,
    light: 0.9,
    river: { z: 32, width: 12, color: '#4d4a2a' },
    trees: {
      count: 260,
      area: [-45, 45, -40, 24],
      style: 'jungle',
      clear: [[-11, 11, -11, 6]],
    },
    seed: 4,
  },
  entities: [
    {
      id: 'cav', kind: 'squad', pos: [0, 0, 0], facing: 0, camo: '#3f5a2a',
      members: [[0, 0, -1.3], [0.2, 0, 1.3]],
      look: { head: 1.45 },
      people: [{ helmet: false, facePaint: true }, { helmet: false, facePaint: true, beard: true }],
    },
    {
      id: 'tropa', kind: 'squad', pos: [-22, 0, 14], facing: Math.PI / 2, camo: '#3f5a2a',
      members: [[0, 0, 0], [-1.6, 0, 0.8], [-3.2, 0, -0.6]],
      look: { head: 1.45 },
      people: [{ helmet: false, facePaint: true }, { helmet: true }, { helmet: false, mustache: true }],
    },
    { id: 'traps', kind: 'traps', spots: [[0, 0]] },
    { id: 'fogo', kind: 'campfire', pos: [6, 0, -4] },
    { id: 'boom', kind: 'impacts', pool: 2 },
    { id: 'agua', kind: 'impacts', pool: 2 },
  ],
  hud: { vhs: false },
  audio: { music: false },
  beats: [
    {
      duration: 2.5,
      narration: '',
      actions: { cav: { poses: ['crouch', 'crouch'], faces: [0, 180] }, tropa: { hidden: true } },
      camera: { from: { pos: [-7, 7, -9], look: [0, 0, -1], fov: 50 }, to: { pos: [-6, 6, -8], look: [0, 0, -1], fov: 46 }, shake: 0.02 },
    },
    // Cavando: a cova abre, torrões voam, o monte cresce, estacas no fim.
    {
      duration: 4.5,
      narration: '',
      actions: { cav: { pose: 'dig' }, traps: { dug: [0, 1] }, tropa: { hidden: true } },
      camera: { from: { look: 'traps', orbit: { dist: 5, yaw: 285, height: 2.6 }, fov: 36 }, to: { look: 'traps', orbit: { dist: 4.4, yaw: 265, height: 2.2 }, fov: 34 }, shake: 0.02 },
    },
    // Câmera baixa na cova aberta (tem que ler como buraco): começa quase rente ao chão e sobe até ver as estacas.
    {
      duration: 2.5,
      narration: '',
      actions: { cav: { poses: ['crouch', 'crouch'] }, tropa: { hidden: true } },
      camera: { from: { look: [0, -0.1, 0], orbit: { dist: 2.8, yaw: 255, height: 0.6 }, fov: 36 }, to: { look: [0, -0.3, 0], orbit: { dist: 2.5, yaw: 285, height: 1.5 }, fov: 36 }, shake: 0.01 },
    },
    // Tapada com galhos e folhas, depois cede.
    {
      duration: 1.5,
      narration: '',
      actions: { traps: { covered: 1 }, tropa: { hidden: true } },
      camera: { from: { look: 'traps', orbit: { dist: 3.8, yaw: 300, height: 1.8 }, fov: 36 } },
    },
    {
      duration: 2.5,
      narration: '',
      actions: { traps: { sprung: [0, 1] }, tropa: { hidden: true } },
      camera: { from: { look: 'traps', orbit: { dist: 3.8, yaw: 300, height: 1.8 }, fov: 36 }, to: { look: 'traps', orbit: { dist: 3.4, yaw: 320, height: 2.2 }, fov: 36 } },
    },
    // Fogueira dakota: cavada, acesa.
    {
      duration: 3,
      narration: '',
      actions: { fogo: { dug: [0, 1] }, tropa: { hidden: true } },
      camera: { from: { look: 'fogo', orbit: { dist: 3, yaw: 200, height: 1.4 }, fov: 36 } },
    },
    {
      duration: 2.5,
      narration: '',
      env: { night: [0, 0.6] },
      actions: { fogo: { lit: 1 }, tropa: { hidden: true } },
      camera: { from: { look: 'fogo.pit', orbit: { dist: 2.2, yaw: 160, height: 1.0 }, fov: 34 }, to: { look: 'fogo.pit', orbit: { dist: 2.0, yaw: 190, height: 0.9 }, fov: 34 } },
    },
    // Explosão abre cratera de verdade.
    {
      duration: 3,
      narration: '',
      env: { night: 0 },
      actions: { boom: { target: CRATER, rate: 0.4, spread: 0 }, tropa: { hidden: true } },
      camera: { from: { look: CRATER, orbit: { dist: 11, yaw: 210, height: 4 }, fov: 44 } },
    },
    {
      duration: 2.5,
      narration: '',
      actions: { tropa: { hidden: true } },
      camera: { from: { look: [-6, 0, -5], orbit: { dist: 4.8, yaw: 150, height: 0.7 }, fov: 38 }, to: { look: [-6, -0.2, -5], orbit: { dist: 4.4, yaw: 120, height: 1.6 }, fov: 38 } },
    },
    // Andando pela clareira de terra e atravessando a cratera: poeira nos passos, descem e sobem na cratera.
    {
      duration: 4,
      narration: '',
      actions: { cav: { pose: 'walk', move: [-6, -5] }, tropa: { hidden: true } },
      camera: { from: { look: 'cav.m0', orbit: { dist: 6, yaw: 120, height: 1.2 }, fov: 40 }, to: { look: 'cav.m0', orbit: { dist: 5.5, yaw: 100, height: 1.0 }, fov: 40 } },
    },
    // Esquadrão no meio das samambaias: o mato abre, poeira nos passos.
    {
      duration: 4.5,
      narration: '',
      actions: { tropa: { pose: 'walk', move: [12, 0] } },
      camera: { from: { look: 'tropa.m0', orbit: { dist: 6.5, yaw: 150, height: 2.4 }, fov: 40 }, to: { look: 'tropa.m0', orbit: { dist: 6, yaw: 170, height: 2.2 }, fov: 40 } },
    },
    // Entrando no rio: respingos e ondas; algo cai na água.
    {
      duration: 4.5,
      narration: '',
      actions: { tropa: { pose: 'walk', move: [0, 16] }, agua: { target: [-6, 0, 34], rate: 0.3, spread: 0 } },
      camera: { from: { look: 'tropa.m0', orbit: { dist: 8, yaw: 110, height: 2.2 }, fov: 42 }, to: { look: 'tropa.m0', orbit: { dist: 7.5, yaw: 90, height: 2 }, fov: 42 } },
    },
    {
      duration: 2,
      narration: '',
      actions: { tropa: { pose: 'idle' } },
      camera: { from: { look: 'tropa.m0', orbit: { dist: 6, yaw: 90, height: 1.6 }, fov: 40 } },
    },
  ],
});
