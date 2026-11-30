import { defineEpisode, type Vec3 } from '../../src/episodes/schema';

/**
 * PORTAL — EP1: O Portal
 * Ouro Preto, noite. Um círculo de transmutação acende na praça, vira portal, cavaleiros levam 40 pessoas.
 * Seis horas depois o Exército chega e um pelotão atravessa. Do outro lado, alguém já esperava.
 *
 * Mapa: praça no centro (x -18..18, z -30..30), igreja ao norte (-z), portal em z = -14.
 * O "outro lado" fica longe, em x = 400 (cinza, dessaturado).
 */

const PORTAL: Vec3 = [0, 0, -14];
const SQUAD: Vec3[] = [
  [-1.4, 0, 0], [1.4, 0, 0], [-1.4, 0, 2.2], [1.4, 0, 2.2],
  [-1.4, 0, 4.4], [1.4, 0, 4.4], [-1.4, 0, 6.6], [1.4, 0, 6.6],
];
const MAP = { pos: [0, 58, 12] as Vec3, look: [0, 0, -4] as Vec3, fov: 55 };

export default defineEpisode({
  id: 'portal-ep01-o-portal',
  title: 'Portal — EP1: O Portal',
  world: {
    ground: 'dirt',
    skyDay: '#7d8796',
    skyNight: '#060812',
    fogNear: 25,
    fogFar: 160,
    hills: [
      { pos: [-115, 0, -30], radius: 70, height: 28 },
      { pos: [115, 0, -50], radius: 70, height: 24 },
      { pos: [0, 0, -160], radius: 90, height: 38 },
    ],
    trees: { count: 160, area: [-170, 170, -190, -75] },
    rocks: { count: 22, area: [380, 420, 40, 70] },
    seed: 7,
  },
  entities: [
    { id: 'town', kind: 'town', center: [0, 0], square: [36, 60], lamps: 6 },
    { id: 'circle', kind: 'circle', pos: PORTAL, radius: 6 },
    { id: 'portal', kind: 'portal', pos: PORTAL, radius: 4.5, frame: false },
    { id: 'crowd', kind: 'crowd', count: 70, area: [-14, 14, -20, 24] },
    { id: 'cav', kind: 'army', unit: 'cavalry', cols: 3, rows: 6, front: [0, 0, -15], emergeAt: -14, tabard: '#2a1a33', trim: '#9a9aaa', torchEvery: 2 },
    { id: 'jeep1', kind: 'vehicle', model: 'jeep', pos: [-6, 0, 16], rotY: Math.PI, color: '#4f5a32' },
    { id: 'jeep2', kind: 'vehicle', model: 'jeep', pos: [6.5, 0, 18], rotY: Math.PI, color: '#4f5a32' },
    { id: 'apc', kind: 'vehicle', model: 'apc', pos: [0, 0, 24], rotY: Math.PI, color: '#4f5a32', flagBR: true },
    { id: 'squad', kind: 'squad', pos: [0, 0, 6], members: SQUAD, camo: '#4f5a32', defaultHidden: true },
    {
      id: 'map',
      kind: 'tactics',
      shapes: {
        cordon: { type: 'line', points: [[-19, -31], [19, -31], [19, 31], [-19, 31], [-19, -31]], color: 'neutral' },
        route: { type: 'arrow', from: [0, 12], to: [0, -9] },
        portalZone: { type: 'circle', center: [0, -14], radius: 6.5, color: 'enemy' },
      },
    },
    // ── o outro lado ──
    { id: 'portal2', kind: 'portal', pos: [400, 0, 0], radius: 4.5 },
    { id: 'squad2', kind: 'squad', pos: [400, 0, 4], facing: 0, members: SQUAD, camo: '#4f5a32', defaultHidden: true },
    { id: 'watcher', kind: 'army', cols: 1, rows: 1, front: [400, 0, 34], yaw: Math.PI, tabard: '#141414', trim: '#4a4a4a', torchEvery: 99, gore: false },
    { id: 'circle2', kind: 'circle', pos: [400, 0, 34], radius: 3 },
  ],
  hud: { counters: ['LEVADOS: {crowd.taken}'] },
  audio: {
    // Narrador: Chatterbox local (GPU). Para uma voz própria, adicione `ref: 'vozes/narrador.wav'`.
    provider: 'local',
    voice: 'narrador',
    ref: 'vozes-sinteticas/narrador-B-william.wav', // grave e melancólico (escolhido no teste)
    exaggeration: 0.4,
    rate: '+4%',
    pitch: '+0Hz',
    pad: 0.4,
    // Personagens no Edge por enquanto (vozes distintas). Teste outras com `npm run voices`.
    cast: {
      baiano: { provider: 'local', voice: 'baiano', ref: 'vozes-sinteticas/baiano.wav' },
      rafaela: { provider: 'local', voice: 'rafaela', ref: 'vozes-sinteticas/rafaela.wav' },
    },
  },
  beats: [
    {
      duration: 4,
      caption: 'Ouro Preto. Uma noite qualquer de inverno.',
      mood: 'calm',
      env: { night: 0.85, fog: 0.15, music: 0.2, ash: 0, desat: 0 },
      actions: { portal: { open: 0 } },
      camera: { from: { pos: [9, 9, 29], look: [0, 6, -30] }, to: { pos: [4, 6, 22], look: [0, 5, -30] }, shake: 0.03 },
    },
    {
      duration: 4,
      caption: 'Até que a praça começou a brilhar.',
      mood: 'whisper',
      env: { music: 0.35 },
      sfx: [{ sound: 'riser', at: 0.5, gain: 0.8 }],
      actions: { circle: { glow: [0, 1] }, portal: { open: 0 } },
      camera: { from: { pos: [7, 2.2, 4], look: PORTAL, fov: 50 }, to: { pos: [4, 3, 1], look: PORTAL, fov: 58 } },
    },
    {
      duration: 3,
      caption: '',
      narration: '',
      env: { music: 0.6 },
      sfx: [{ sound: 'portal', at: 0 }, { sound: 'boom', at: 0.3 }, { sound: 'horn', at: 1.2 }],
      actions: { circle: { glow: 1, pillar: [1, 0.2] }, portal: { open: [0, 1], unstable: [0.8, 0.2] }, crowd: { flee: [0, -14] } },
      camera: { from: { pos: [0, 3, 9], look: 'portal', fov: 50 }, to: { pos: [0, 2.5, 13], look: 'portal', fov: 62 } },
    },
    {
      duration: 4.5,
      caption: 'Cavaleiros de armadura, saindo de outro mundo.',
      mood: 'urgent',
      env: { music: 0.85 },
      actions: {
        circle: { glow: 1 },
        cav: { speed: 5, torches: true },
        crowd: { flee: [0, -14], abduct: { to: [0, 1, -14], rate: 5, max: 40 } },
      },
      camera: { from: { pos: [-15, 3, -4], look: 'cav.front' }, to: { pos: [-11, 2.4, 6], look: 'cav.front' } },
    },
    {
      duration: 5,
      checkpoint: true,
      caption: 'Quarenta pessoas foram levadas. Entre elas, um professor de química.',
      mood: 'tense',
      env: { music: 0.7 },
      actions: {
        circle: { glow: 1 },
        cav: { speed: -5, torches: true },
        crowd: { flee: [0, -14], abduct: { to: [0, 1, -14], rate: 5, max: 40 } },
      },
      camera: { from: { pos: [9, 4, 2], look: 'portal' }, to: { pos: [6, 3, -3], look: 'portal' } },
    },
    {
      duration: 4.5,
      label: '6 HORAS DEPOIS',
      objective: 'Resgatar os 40 civis',
      checkpoint: true,
      caption: 'Seis horas depois, o Exército chegou.',
      mood: 'epic',
      env: { music: 0.4, fog: 0.25 },
      sfx: [{ sound: 'radio', at: 1.5 }],
      actions: {
        circle: { glow: 0.6 },
        portal: { open: 1, unstable: 0.15 },
        jeep1: { offset: [35, 0], headlights: true },
        jeep2: { offset: [40, 0], headlights: true },
        apc: { offset: [45, 0], headlights: true },
      },
      camera: { from: { pos: [-11, 2.6, 34], look: 'apc' }, to: { pos: [-8, 4, 30], look: 'portal' } },
    },
    {
      duration: 5,
      card: { title: 'Estratégia', text: 'Cercar a praça e mandar um pelotão pelo portal.' },
      caption: 'Estratégia: cercar a praça e mandar um pelotão pelo portal.',
      mood: 'tense',
      env: { fog: -1.2, music: 0.45 },
      actions: {
        circle: { glow: 0.6 },
        squad: { hidden: false },
        jeep1: { headlights: true }, jeep2: { headlights: true }, apc: { headlights: true },
        map: { show: ['cordon', 'route', 'portalZone'] },
      },
      camera: { from: MAP, to: { ...MAP, pos: [0, 48, 16] }, shake: 0.02 },
    },
    {
      duration: 3.5,
      caption: 'BAIANO: Tenente, isso aí não tá no manual.',
      narration: 'Tenente... isso aí não tá no manual não.',
      speaker: 'baiano',
      env: { fog: 0.25, music: 0.3 },
      actions: { circle: { glow: 0.6 }, squad: { hidden: false }, apc: { headlights: true }, jeep1: { headlights: true }, jeep2: { headlights: true } },
      camera: { from: { pos: [3.5, 2.3, 15], look: 'portal', fov: 45 }, to: { pos: [2.5, 2.1, 13], look: 'portal', fov: 42 }, shake: 0.05 },
    },
    {
      duration: 4.5,
      caption: 'RAFAELA: Pelotão... comigo.',
      narration: 'Pelotão... comigo.',
      speaker: 'rafaela',
      mood: 'tense',
      env: { music: [0.5, 0.9] },
      sfx: [{ sound: 'riser', at: 1 }, { sound: 'boom', at: 3.9 }],
      actions: {
        circle: { glow: 1, pillar: [0, 1] },
        portal: { open: 1, unstable: [0.2, 0.9] },
        squad: { hidden: false, advance: [0, 19] },
        apc: { headlights: true }, jeep1: { headlights: true }, jeep2: { headlights: true },
      },
      camera: { from: { pos: [0, 3.2, 18], look: 'portal', fov: 52 }, to: { pos: [0, 3.6, 7], look: 'portal', fov: 64 } },
    },
    {
      duration: 5,
      caption: 'Do outro lado, alguém já esperava por eles.',
      mood: 'whisper',
      objective: '',
      env: { night: 0.45, fog: 0.5, music: [0.3, 0.8], ash: 1, desat: 0.85 },
      sfx: [{ sound: 'boom', at: 3 }],
      actions: {
        portal2: { open: [1, 0.7] },
        squad2: { hidden: false },
        circle2: { glow: [0, 1] },
      },
      camera: { from: { pos: [407, 2.2, 2], look: 'squad2', fov: 50 }, to: { pos: [404, 3, 6], look: [400, 1.6, 34], fov: 32 } },
    },
  ],
});
