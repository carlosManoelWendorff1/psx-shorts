import { defineEpisode, type Vec3 } from './schema';

/** Episódio de teste: um soldado em cada pose, lado a lado (para conferir o esqueleto). */
const POSES = ['idle', 'walk', 'run', 'crouch', 'aim', 'crouchAim', 'prone', 'proneAim', 'crawl', 'binoculars', 'proneBinoculars', 'dig', 'sit', 'signal'];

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
      members: POSES.map((_, i) => [(i % 7) * 3 - 9, 0, Math.floor(i / 7) * 4] as Vec3),
      look: { head: 1.4 },
      people: POSES.map(() => ({ helmet: false, facePaint: true })),
    },
  ],
  // Uma cena por pose: câmera de 3/4 em cada soldado.
  beats: POSES.map((name, i) => ({
    duration: 1,
    caption: name,
    narration: '',
    actions: { sq: { poses: POSES, face: 90 } },
    camera: { from: { look: `sq.m${i}`, orbit: { dist: 3.6, yaw: 40, height: 0.8 }, fov: 50 } },
  })),
});
