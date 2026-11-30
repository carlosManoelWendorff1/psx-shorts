import { defineEpisode, type Vec3 } from '../../src/episodes/schema';

/**
 * Episódio de teste do esqueleto: um soldado em cada pose (close de 3/4 em cada um),
 * um grupo andando (passadas sem patinar) e os portugueses articulados (marcha, mira, recarga, susto, mortes).
 */
const POSES = [
  'idle', 'lookAround', 'aim', 'crouch', 'crouchAim', 'prone', 'proneAim', 'binoculars', 'proneBinoculars',
  'dig', 'sit', 'signal', 'signalStop', 'signalAdvance', 'signalDown', 'reload', 'startled',
  'deathBack', 'deathKnees', 'deathSide',
];
/** Poses com passada: andam juntas, lado a lado. */
const GAITS = ['walk', 'patrol', 'run', 'crawl'];
const PT_POSES = ['idle', 'lookAround', 'aim', 'startled', 'crouchAim', 'signalStop'];

const cam = (look: string, yaw = 125, dist = 3.6, height = 0.7, fov = 44) => ({ from: { look, orbit: { dist, yaw, height }, fov } });

export default defineEpisode({
  id: 'teste-poses',
  title: 'Teste de poses',
  world: { ground: 'grass', fogNear: 60, fogFar: 200, skyDay: '#9fb0b8' },
  entities: [
    {
      id: 'sq',
      kind: 'squad',
      pos: [0, 0, 0],
      facing: Math.PI / 2,
      camo: '#3f5a2a',
      members: POSES.map((_, i) => [(i % 7) * 4 - 12, 0, Math.floor(i / 7) * 5] as Vec3),
      look: { head: 1.4 },
      people: POSES.map((_, i) => ({ helmet: i % 3 === 0, facePaint: true, mustache: i % 4 === 1 })),
    },
    {
      id: 'andar',
      kind: 'squad',
      pos: [-6, 0, 22],
      facing: Math.PI / 2,
      camo: '#5a5a32',
      members: GAITS.map((_, i) => [0, 0, i * 6] as Vec3),
      look: { head: 1.4 },
      people: GAITS.map(() => ({ helmet: false, facePaint: true })),
    },
    {
      id: 'pt', kind: 'army', unit: 'conquistador', cols: 1, rows: 1, front: [0, 0, 0], yaw: 0,
      tabard: '#7a1a1a', trim: '#d4b04a', torchEvery: 99,
      look: { head: 1.5, mustache: 0.8, beard: 0.4, helmet: 0.7 },
      spots: [[0, 40, 0], [3, 40, 0], [6, 40, 0], [9, 40, 0]],
    },
    {
      id: 'tropa', kind: 'army', unit: 'conquistador', cols: 12, rows: 8, spacing: 1.3, front: [30, 0, 30], yaw: 0,
      tabard: '#7a1a1a', trim: '#d4b04a', torchEvery: 9, look: { head: 1.45, mustache: 0.7, beard: 0.3, helmet: 0.75 },
    },
    {
      id: 'fauna', kind: 'fauna',
      species: [
        { type: 'macaco', count: 1, area: [-30, -30, -40, -40], y: -9.4 },
        { type: 'capivara', count: 1, area: [-40, -40, -40, -40] },
        { type: 'onca', count: 1, area: [-55, -55, -46, -46] },
      ],
    },
  ],
  beats: [
    // Uma cena por pose: câmera de 3/4 em cada soldado.
    ...POSES.map((name, i) => ({
      duration: name === 'reload' ? 3 : /^death|startled/.test(name) ? 1.6 : 1.1,
      caption: name,
      narration: '',
      actions: { sq: { poses: POSES, face: 90 }, tropa: { hidden: true } },
      camera: cam(`sq.m${i}`, /prone|crawl/.test(name) ? 120 : 125, /prone|death/.test(name) ? 4.4 : 4.0, /prone|death/.test(name) ? 1.4 : 0.5),
    })),
    // Passadas: o grupo anda 10 m; câmera de lado, baixa, para ver os pés.
    ...GAITS.map((name, i) => ({
      duration: 2,
      caption: `${name} (andando)`,
      narration: '',
      actions: { sq: { poses: POSES }, andar: { poses: GAITS, move: [5, 0] as [number, number] }, tropa: { hidden: true } },
      camera: cam(`andar.m${i}`, 10, 4.2, 0.1, 46),
    })),
    // Portugueses articulados: todos na mesma pose por beat.
    ...PT_POSES.map((pose, i) => ({
      duration: pose === 'startled' ? 2 : 1.4,
      caption: `PT ${pose}`,
      narration: '',
      actions: { pt: { pose, stagger: 0 }, tropa: { hidden: true } },
      camera: cam(`pt.u${i % 4}`, 40, 3.4, 0.6, 44),
    })),
    { duration: 7, caption: 'PT reload (arcabuz)', narration: '', actions: { pt: { pose: 'reload', stagger: 0 }, tropa: { hidden: true } }, camera: cam('pt.u1', 30, 3.2, 0.5, 44) },
    { duration: 2.5, caption: 'PT mortes', narration: '', actions: { pt: { pose: 'idle', kill: 3 }, tropa: { hidden: true } }, camera: cam('pt.u2', 20, 6.5, 1.8, 50) },
    { duration: 3, caption: 'PT marcha (formação)', narration: '', actions: { pt: { hidden: true }, tropa: { speed: 1.6 } }, camera: cam('tropa.hero', 30, 6, 1.0, 50) },
    // Bichos: comportamentos parados (macaco coça/balança, capivara pasta/senta, onça espreita).
    { duration: 9, caption: 'macaco', narration: '', actions: { pt: { hidden: true }, tropa: { hidden: true }, fauna: { show: ['macaco'] } }, camera: cam('fauna.macaco', 30, 5, 0.6, 50) },
    { duration: 12, caption: 'capivara', narration: '', actions: { pt: { hidden: true }, tropa: { hidden: true }, fauna: { show: ['capivara'] } }, camera: cam('fauna.capivara', 60, 4.5, 0.8, 50) },
    { duration: 12, caption: 'onça', narration: '', actions: { pt: { hidden: true }, tropa: { hidden: true }, fauna: { show: ['onca'] } }, camera: cam('fauna.onca', 20, 6, 0.8, 50) },
    { duration: 2.5, caption: 'PT formação mortes', narration: '', actions: { pt: { hidden: true }, tropa: { speed: 0, killsPerSec: 6 } }, camera: cam('tropa.front', 25, 16, 6, 50) },
  ],
});
