import { defineEpisode } from '../../src/episodes/schema';

/**
 * Exército medieval x 5 soldados modernos com um jipe, dia a dia.
 * Edite livremente: textos, câmeras, munição, velocidade do exército...
 * Âncoras disponíveis: "army.front", "army.center", "squad", "jeep".
 */
export default defineEpisode({
  id: 'medieval-vs-modern',
  title: 'Exército medieval x 5 soldados modernos',
  world: {
    ground: 'grass',
    fogNear: 35,
    fogFar: 190,
    hills: [{ pos: [0, 0, 18], radius: 20, height: 3.2 }],
    trees: { count: 90, area: [-110, 110, -140, -75] },
  },
  entities: [
    { id: 'army', kind: 'army', cols: 60, rows: 25, front: [0, 0, -32], bannerEvery: 47 },
    { id: 'jeep', kind: 'vehicle', model: 'jeep', pos: [0, 0, 19.5], rotY: Math.PI },
    {
      id: 'squad',
      kind: 'squad',
      pos: [0, 3.1, 18],
      members: [[-3.2, 0, -1.2], [3.2, 0, -1.2], [-1.6, -0.05, -2.8], [1.6, -0.05, -2.8], [0, 1.25, 1.4]],
    },
  ],
  hud: {
    title: '{label}',
    bars: [
      { stat: 'ammo', label: 'MUNIÇÃO', color: '#e8c25a' },
      { stat: 'fuel', label: 'COMBUSTÍVEL', color: '#8fc7d8' },
    ],
    counters: ['{army.alive} x {squad.count}'],
  },
  beats: [
    {
      duration: 6,
      label: 'DIA 1',
      caption: '5 soldados modernos contra 1.500 cavaleiros. No primeiro dia, é um massacre.',
      env: { night: 0 },
      stats: { ammo: [100, 70], fuel: [100, 92] },
      actions: { army: { speed: 4, killsPerSec: 45 }, squad: { firing: true, target: 'army.front' } },
      camera: { from: { pos: [0, 38, 70], look: [0, 0, -10] }, to: { pos: [9, 8, 31], look: 'army.front' } },
    },
    {
      duration: 5,
      label: 'DIA 2',
      caption: 'O exército recua. O rei acha que é bruxaria.',
      stats: { ammo: 70, fuel: [92, 85] },
      actions: { army: { speed: -5 } },
      camera: { from: { pos: [-22, 6, -8], look: 'army.front' }, to: { pos: [-26, 9, -24], look: 'army.center' } },
    },
    {
      duration: 6,
      label: 'DIA 3',
      caption: 'Mas cada soldado carrega uns 210 tiros. Já foi metade.',
      stats: { ammo: [70, 45], fuel: [85, 70] },
      actions: { army: { speed: 3, killsPerSec: 25 }, squad: { firing: true, target: 'army.front' } },
      camera: { from: { pos: [1.5, 5.6, 22.5], look: [0, 4.4, 14], fov: 40 }, to: { pos: [-3, 6.5, 25], look: 'army.front', fov: 45 } },
    },
    {
      duration: 7,
      label: 'DIA 5',
      caption: 'Eles atacam à noite. Mas os modernos enxergam no escuro.',
      env: { night: [0.3, 1] },
      stats: { ammo: [45, 15], fuel: [70, 40] },
      actions: {
        army: { speed: 2, killsPerSec: 30 },
        squad: { firing: true, target: 'army.front' },
        jeep: { headlights: true },
      },
      camera: { from: { pos: [18, 10, 34], look: 'jeep' }, to: { pos: [10, 6, 30], look: 'army.front' } },
    },
    {
      duration: 6,
      label: 'DIA 7',
      caption: 'O combustível acaba. O jipe vira só uma barricada.',
      env: { night: [1, 0.15] },
      stats: { ammo: [15, 8], fuel: [40, 0] },
      actions: { army: { speed: 0.5, killsPerSec: 5 }, squad: { firing: true, target: 'army.front', spread: 8 } },
      camera: { from: { pos: [5, 4.6, 26], look: 'jeep' }, to: { pos: [3.5, 5.2, 29], look: 'jeep' } },
    },
    {
      duration: 7,
      label: 'DIA 10',
      caption: 'Sem munição. Sem comida. Agora são 5 contra centenas.',
      env: { night: 0.15, fog: [0, 0.6] },
      stats: { ammo: [8, 0] },
      actions: { army: { speed: 1.2, killsPerSec: 3 } },
      camera: { from: { pos: [0, 60, 42], look: [0, 0, 5] }, to: { pos: [0, 30, 46], look: [0, 0, 12] }, shake: 0.02 },
    },
    {
      duration: 5,
      label: 'DIA 14',
      caption: 'Eles sobrevivem? Comenta quem vence.',
      env: { night: [0.15, 0.6], fog: 0.6 },
      actions: { army: { speed: 0.4, torches: true } },
      camera: { from: { pos: [2.5, 5, 23.5], look: [0, 4.6, 16], fov: 40 }, to: { pos: [0, 7, 31], look: 'army.front', fov: 50 } },
    },
  ],
});
