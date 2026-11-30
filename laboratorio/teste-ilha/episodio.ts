import { detail, follow, wide } from '../../src/engine/camera/macros';
import { defineEpisode } from '../../src/episodes/schema';

/**
 * Teste visual da ilha (Arquivo #002): enseada com o galeão pirata, ruínas do forte espanhol no alto da praia,
 * bordada contra a praia perto do forte, botes remando, noite com lanternas, explosão do paiol, navio em chamas
 * e afundando. Sem narração e sem personagens (piratas e operadores vêm depois).
 *
 *   npm run render -- teste-ilha --out out/teste-ilha.mp4
 *   npm run qa -- teste-ilha
 */
export default defineEpisode({
  id: 'teste-ilha',
  title: 'Teste da ilha, do forte e do galeão',
  world: {
    ground: 'sand',
    size: 340,
    skyDay: '#9cc3d6',
    skyNight: '#050912',
    fogNear: 110,
    fogFar: 460,
    seed: 7,
    island: {
      center: [0, 0],
      radius: 75,
      height: 16,
      beach: 14,
      cove: { angle: 0, width: 80, depth: 30 },
      plateaus: [{ x: 0, z: 12, radius: 14 }],
      palms: 240,
      rocks: 46,
    },
    trees: { count: 50, area: [-80, 80, -80, 40], style: 'jungle', clear: [[-16, 16, -4, 30]] },
  },
  entities: [
    { id: 'forte', kind: 'fort', pos: [0, 0, 12], rotY: 0, size: 22 },
    { id: 'galeao', kind: 'ship', model: 'galleon', pos: [0, 0, 76], rotY: Math.PI / 2 },
    { id: 'bote1', kind: 'boat', model: 'rowboat', pos: [-20, 0, 64], rotY: Math.PI, seats: 10 },
    { id: 'bote2', kind: 'boat', model: 'rowboat', pos: [-30, 0, 66], rotY: Math.PI, seats: 8, color: '#5a3d22' },
    { id: 'preto', kind: 'boat', model: 'inflatable', pos: [-62, 0, 108], rotY: 2.4, seats: 6 },
  ],
  hud: { vhs: false },
  audio: { music: false, loudness: { truePeak: -1.5 } },
  beats: [
    // 0 — Jolly Roger tremulando de perto.
    {
      duration: 3,
      narration: '',
      camera: { from: detail('galeao.flag', 5, { yaw: 30, tilt: 4 }), to: detail('galeao.flag', 6.5, { yaw: 50, tilt: 0 }), shake: 0.03 },
    },
    // 1 — abre para o galeão ancorado na enseada.
    {
      duration: 4,
      narration: '',
      camera: { from: wide('galeao', { dist: 46, yaw: 40, height: 12, fov: 46 }), to: wide('galeao', { dist: 62, yaw: 20, height: 18, fov: 46 }), shake: 0.03 },
    },
    // 2 — plano de estabelecer: enseada, praia, forte no alto; galeão no primeiro plano.
    {
      duration: 4.5,
      narration: '',
      camera: { from: { pos: [64, 44, 165], look: [-6, 3, 44], fov: 42 }, to: { pos: [46, 48, 162], look: [-6, 3, 40], fov: 42 }, shake: 0.02 },
    },
    // 3 — as ruínas do forte vistas da praia: muralha, portão, guaritas, torre.
    {
      duration: 4,
      narration: '',
      camera: { from: wide('forte.gate', { dist: 22, yaw: 25, height: 3, fov: 44 }), to: wide('forte.gate', { dist: 18, yaw: 5, height: 5, fov: 42 }), shake: 0.03 },
    },
    // 4 — torre de vigia (posto do atirador).
    {
      duration: 3,
      narration: '',
      camera: { from: detail('forte.tower', 6, { yaw: 150, tilt: 10 }), to: detail('forte.tower', 7, { yaw: 120, tilt: 18 }), shake: 0.02 },
    },
    // 5 — bordada: os canhões de bombordo disparam contra o forte.
    {
      duration: 4.5,
      narration: '',
      actions: { galeao: { broadside: { target: 'forte.gate', at: 0.5, interval: 0.22, spread: 9 } } },
      camera: { from: wide('galeao.cannons', { dist: 26, yaw: 235, height: 5, fov: 46 }), to: wide('galeao.cannons', { dist: 30, yaw: 222, height: 7, fov: 46 }), shake: 0.04 },
    },
    // 6 — as balas chegando na praia e na encosta do forte: crateras e terra voando.
    {
      duration: 4.5,
      narration: '',
      actions: { galeao: { broadside: { target: 'forte.gate', at: 0.2, interval: 0.2, spread: 10 } } },
      camera: { from: wide('forte.gate', { dist: 40, yaw: 40, height: 10, fov: 44 }), to: wide('forte.gate', { dist: 36, yaw: 30, height: 9, fov: 44 }), shake: 0.05 },
    },
    // 7 — botes remando para a praia.
    {
      duration: 5,
      narration: '',
      actions: { bote1: { to: [-2, 52] }, bote2: { to: [-10, 53] } },
      camera: { from: follow('bote1', { dist: 12, yaw: 205, height: 4, fov: 42 }), to: follow('bote1', { dist: 11, yaw: 190, height: 3.5, fov: 42 }), shake: 0.04 },
    },
    // 8 — encalhando na areia.
    {
      duration: 3.5,
      narration: '',
      actions: { bote1: { to: [1, 45.4] }, bote2: { to: [-6, 45.8] } },
      camera: { from: wide([0, 0.5, 46], { dist: 16, yaw: 195, height: 4.5, fov: 44 }), to: wide([0, 0.5, 46], { dist: 14, yaw: 205, height: 3.5, fov: 44 }), shake: 0.03 },
    },
    // 9 — noite: lanternas da popa.
    {
      duration: 4,
      label: 'NOITE',
      narration: '',
      env: { night: 1 },
      camera: { from: detail('galeao.stern', 10, { yaw: 220, tilt: 8 }), to: detail('galeao.stern', 12, { yaw: 240, tilt: 10 }), shake: 0.02 },
    },
    // 10 — o bote preto chegando no escuro.
    {
      duration: 5,
      narration: '',
      actions: { preto: { to: [-24, 70] } },
      camera: { from: follow('preto', { dist: 13, yaw: 330, height: 3.5, fov: 42 }), to: follow('preto', { dist: 12, yaw: 300, height: 3, fov: 42 }), shake: 0.03 },
    },
    // 11 — explosão do paiol, vista do mar (de longe, para caber a bola de fogo e a coluna).
    {
      duration: 6,
      narration: '',
      actions: { galeao: { explode: 1.2 } },
      camera: { from: { pos: [-72, 7, 100], look: [0, 14, 76], fov: 52 }, to: { pos: [-76, 8, 102], look: [0, 18, 76], fov: 54 }, shake: 0.04 },
    },
    // 12 — galeão em chamas, de perto.
    {
      duration: 5,
      narration: '',
      actions: { galeao: { fire: [0.6, 1] } },
      camera: { from: wide('galeao.deck', { dist: 85, yaw: 320, height: 12, fov: 46 }), to: wide('galeao.deck', { dist: 76, yaw: 335, height: 9, fov: 46 }), shake: 0.03, avoid: false },
    },
    // 13 — afundando.
    {
      duration: 8,
      narration: '',
      actions: { galeao: { fire: 1, sink: [0, 1] } },
      camera: { from: wide('galeao', { dist: 70, yaw: 330, height: 14, fov: 42 }), to: wide([0, 2, 76], { dist: 74, yaw: 340, height: 16, fov: 42 }), shake: 0.02, avoid: false },
    },
  ],
});
