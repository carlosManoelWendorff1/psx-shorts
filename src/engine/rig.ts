import * as THREE from 'three';
import { box, merge } from './models';
import type { PsxMaterials } from './psx/materials';
import { canvasTexture, tex } from './psx/textures';
import type { Traits } from './traits';

/**
 * Soldado articulado (low-poly, caricato): quadril → tronco → cabeça/braços; pernas no quadril; arma no tronco.
 * Origem nos pés, olhando para +z. As poses giram as juntas; nada de esqueleto de verdade — só grupos com pivô.
 */
export interface Rig {
  root: THREE.Group; // posição/rotação no mundo
  body: THREE.Group; // inclina o corpo todo (deitar/rastejar)
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  weapon: THREE.Group;
  binoculars: THREE.Object3D;
  shovel: THREE.Object3D;
  /** Ponta do cano, no espaço da arma. */
  muzzle: THREE.Vector3;
  /** Centro do rosto, no espaço da cabeça. */
  face: THREE.Vector3;
}

const HIP_Y = 0.82;
const SHOULDER_Y = 0.72; // acima do quadril
const NECK_Y = 0.86;

function facePaintTex(skin: string) {
  return canvasTexture(8, (g) => {
    g.fillStyle = skin; g.fillRect(0, 0, 8, 8);
    g.fillStyle = '#1f2a14'; g.fillRect(0, 2, 8, 1); g.fillRect(0, 5, 8, 2);
    g.fillStyle = '#3d4a22'; g.fillRect(0, 3, 3, 1); g.fillRect(5, 4, 3, 1);
  });
}

/** Olhos caricatos: brancos grandes + pupilas. Retorna malhas prontas para pôr na cabeça. */
export function eyes(m: PsxMaterials, H: number, y: number, z: number, spread = 0.085): THREE.Mesh[] {
  const s = 0.085 * H;
  return [
    new THREE.Mesh(merge([box(s, s * 1.1, 0.03, -spread * H, y, z), box(s, s * 1.1, 0.03, spread * H, y, z)]), m.basic({ color: '#f2efe6' })),
    new THREE.Mesh(merge([box(s * 0.5, s * 0.6, 0.03, -spread * H, y - s * 0.1, z + 0.012), box(s * 0.5, s * 0.6, 0.03, spread * H, y - s * 0.1, z + 0.012)]), m.basic({ color: '#111111' })),
  ];
}

export function buildSoldierRig(m: PsxMaterials, camo: string, tr: Traits): Rig {
  const H = tr.head;
  const camoMat = m.lambert({ map: tex.camo(camo) });
  const dark = m.lambert({ map: tex.dark() });
  const strap = m.lambert({ color: '#2a2a1e' });
  const vest = m.lambert({ color: '#3a3d27' });
  const skin = m.lambert({ color: tr.skin });
  const hairMat = m.lambert({ color: tr.hair });

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const hips = new THREE.Group();
  hips.position.y = HIP_Y;
  body.add(hips);

  // Pernas (pivô no quadril) com coturno.
  const leg = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    g.add(new THREE.Mesh(box(0.26, 0.62, 0.3, 0, -0.31, 0), camoMat));
    g.add(new THREE.Mesh(merge([box(0.28, 0.22, 0.36, 0, -0.71, 0.03), box(0.28, 0.05, 0.4, 0, -0.8, 0.04)]), dark)); // coturno
    g.add(new THREE.Mesh(box(0.28, 0.12, 0.08, 0, -0.42, 0.15), strap)); // joelheira
    hips.add(g);
    return g;
  };
  const legL = leg(-0.16), legR = leg(0.16);

  // Tronco (pivô no quadril): farda, colete, cinto com bolsas, mochila.
  const torso = new THREE.Group();
  hips.add(torso);
  torso.add(new THREE.Mesh(box(0.66, 0.8, 0.4, 0, 0.4, 0), camoMat));
  torso.add(new THREE.Mesh(box(0.72, 0.48, 0.46, 0, 0.52, 0), vest));
  torso.add(new THREE.Mesh(merge([box(0.7, 0.08, 0.44, 0, 0.06, 0), box(0.14, 0.14, 0.1, -0.2, 0.1, 0.24), box(0.14, 0.14, 0.1, 0.2, 0.1, 0.24), box(0.12, 0.16, 0.1, 0.08, 0.5, 0.25), box(0.12, 0.16, 0.1, -0.08, 0.5, 0.25)]), strap)); // cinto + bolsas
  torso.add(new THREE.Mesh(merge([box(0.5, 0.55, 0.26, 0, 0.5, -0.33), box(0.52, 0.12, 0.28, 0, 0.82, -0.33)]), camoMat)); // mochila

  // Cabeça (pivô no pescoço).
  const head = new THREE.Group();
  head.position.y = NECK_Y;
  torso.add(head);
  const hy = 0.2 * H; // centro da cabeça acima do pescoço
  const faceZ = 0.18 * H;
  head.add(new THREE.Mesh(merge([box(0.36 * H, 0.4 * H, 0.36 * H, 0, hy, 0), box(0.06 * H, 0.1 * H, 0.06 * H, -0.19 * H, hy, 0), box(0.06 * H, 0.1 * H, 0.06 * H, 0.19 * H, hy, 0)]), tr.facePaint ? m.lambert({ map: facePaintTex(tr.skin) }) : skin));
  head.add(new THREE.Mesh(box(0.1 * H, 0.13 * H, 0.1 * H, 0, hy - 0.04 * H, faceZ + 0.03 * H), skin)); // nariz
  head.add(...eyes(m, H, hy + 0.05 * H, faceZ + 0.005));
  head.add(new THREE.Mesh(box(0.14 * H, 0.03 * H, 0.03, 0, hy - 0.12 * H, faceZ + 0.005), m.basic({ color: '#3a1e14' }))); // boca
  if (tr.helmet) head.add(new THREE.Mesh(merge([box(0.48 * H, 0.22 * H, 0.5 * H, 0, hy + 0.24 * H, 0), box(0.5 * H, 0.04, 0.54 * H, 0, hy + 0.14 * H, 0)]), m.lambert({ map: tex.camo('#565a35', 21) })));
  else {
    head.add(new THREE.Mesh(merge([box(0.82 * H, 0.04, 0.82 * H, 0, hy + 0.17 * H, 0), box(0.42 * H, 0.16 * H, 0.42 * H, 0, hy + 0.27 * H, 0)]), camoMat)); // chapéu de selva
    head.add(new THREE.Mesh(box(0.38 * H, 0.06 * H, 0.38 * H, 0, hy + 0.19 * H, -0.02), hairMat));
  }
  if (tr.beard) head.add(new THREE.Mesh(box(0.36 * H, 0.16 * H, 0.1 * H, 0, hy - 0.16 * H, faceZ - 0.02), hairMat));
  if (tr.mustache) head.add(new THREE.Mesh(box(0.3 * H, 0.05 * H, 0.06 * H, 0, hy - 0.08 * H, faceZ + 0.02), hairMat));
  const binoculars = new THREE.Mesh(merge([box(0.1, 0.1, 0.18, -0.07, hy + 0.04 * H, faceZ + 0.12), box(0.1, 0.1, 0.18, 0.07, hy + 0.04 * H, faceZ + 0.12)]), dark);
  binoculars.visible = false;
  head.add(binoculars);

  // Braços (pivô no ombro) com mão.
  const arm = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, SHOULDER_Y, 0);
    g.add(new THREE.Mesh(box(0.18, 0.62, 0.2, 0, -0.31, 0), camoMat));
    g.add(new THREE.Mesh(box(0.16, 0.14, 0.16, 0, -0.68, 0), skin)); // mão
    torso.add(g);
    return g;
  };
  const armL = arm(-0.43), armR = arm(0.43);
  const shovel = new THREE.Mesh(merge([box(0.05, 0.05, 0.9, 0, -0.68, 0.4), box(0.22, 0.03, 0.26, 0, -0.68, 0.92)]), dark);
  shovel.visible = false;
  armR.add(shovel);

  // Fuzil (preso ao tronco; cada pose o posiciona).
  const weapon = new THREE.Group();
  weapon.add(new THREE.Mesh(merge([box(0.08, 0.13, 0.95, 0, 0, 0.2), box(0.07, 0.22, 0.09, 0, -0.14, 0.1), box(0.06, 0.16, 0.08, 0, -0.1, 0.38), box(0.06, 0.07, 0.25, 0, 0.1, 0.15), box(0.08, 0.1, 0.3, 0, -0.02, -0.38)]), dark));
  torso.add(weapon);

  root.scale.set(tr.build, tr.height, tr.build);
  return { root, body, hips, torso, head, armL, armR, legL, legR, weapon, binoculars, shovel, muzzle: new THREE.Vector3(0, 0, 0.7), face: new THREE.Vector3(0, hy, faceZ) };
}

// ---------- poses ----------

/** Ângulos de uma pose (radianos). `arms`: [pitchL, pitchR, rollL, rollR]. */
interface PoseDef {
  bodyPitch?: number; // deitar = π/2
  hipsY?: number;
  torso?: number;
  head?: number;
  legs?: [number, number];
  arms?: [number, number, number, number];
  weapon?: 'carry' | 'aim' | 'back' | 'aimProne' | 'low';
  binoculars?: boolean;
  shovel?: boolean;
  /** Animação cíclica (0..1 de força). */
  cycle?: 'walk' | 'run' | 'crawl' | 'dig' | 'look';
}

export const POSES: Record<string, PoseDef> = {
  idle: { arms: [-0.5, -0.7, 0.15, -0.2], weapon: 'carry', cycle: 'look' },
  walk: { arms: [-0.5, -0.7, 0.15, -0.2], weapon: 'carry', cycle: 'walk' },
  run: { torso: 0.25, arms: [-0.6, -0.9, 0.15, -0.2], weapon: 'carry', cycle: 'run' },
  crouch: { hipsY: -0.38, legs: [-1.25, -0.7], torso: 0.3, arms: [-0.7, -0.9, 0.15, -0.2], weapon: 'carry', cycle: 'look' },
  aim: { arms: [-1.45, -1.25, 0.35, -0.1], head: 0.08, weapon: 'aim' },
  crouchAim: { hipsY: -0.38, legs: [-1.25, -0.7], torso: 0.1, arms: [-1.45, -1.25, 0.35, -0.1], head: 0.08, weapon: 'aim' },
  prone: { bodyPitch: Math.PI / 2 - 0.05, hipsY: -0.62, arms: [-2.7, -2.7, 0.25, -0.25], head: -1.2, weapon: 'aimProne', cycle: 'look' },
  proneAim: { bodyPitch: Math.PI / 2 - 0.05, hipsY: -0.62, arms: [-2.75, -2.6, 0.3, -0.2], head: -1.25, weapon: 'aimProne' },
  crawl: { bodyPitch: Math.PI / 2 - 0.05, hipsY: -0.62, arms: [-2.6, -2.6, 0.3, -0.3], head: -1.2, weapon: 'aimProne', cycle: 'crawl' },
  binoculars: { hipsY: -0.38, legs: [-1.25, -0.7], torso: 0.05, arms: [-2.0, -2.0, 0.55, -0.55], weapon: 'back', binoculars: true },
  proneBinoculars: { bodyPitch: Math.PI / 2 - 0.05, hipsY: -0.62, arms: [-2.9, -2.9, 0.55, -0.55], head: -1.3, weapon: 'back', binoculars: true },
  dig: { hipsY: -0.2, legs: [-0.6, -0.2], torso: 0.75, arms: [-1.0, -1.1, 0.1, -0.1], weapon: 'back', shovel: true, cycle: 'dig' },
  sit: { hipsY: -0.55, legs: [-1.5, -1.4], torso: 0.1, arms: [-0.9, -0.9, 0.2, -0.2], weapon: 'back', cycle: 'look' },
  signal: { arms: [-0.5, -3.0, 0.15, 0.2], weapon: 'low', cycle: 'look' },
};

export type PoseName = keyof typeof POSES;

const WEAPON_AT = {
  carry: { p: [0.05, 0.45, 0.32], r: [-0.25, 0, 0.6] },
  aim: { p: [0.18, 0.62, 0.38], r: [0, 0, 0] },
  aimProne: { p: [0.14, 0.95, -0.06], r: [-Math.PI / 2 + 0.05, 0, 0] },
  back: { p: [0.1, 0.55, -0.48], r: [0.4, 0, 0.7] },
  low: { p: [-0.25, 0.25, 0.3], r: [-0.9, 0, 0] },
} as const;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Aplica a mistura das poses `a` → `b` (k = 0..1) no instante t (para os ciclos). `phase` desencontra membros. */
export function applyPose(r: Rig, a: string, b: string, k: number, t: number, phase: number, moving: boolean): void {
  const A = POSES[a] ?? POSES.idle, B = POSES[b] ?? POSES.idle;
  const mix = (f: (p: PoseDef) => number) => lerp(f(A), f(B), k);
  const legs = (p: PoseDef) => p.legs ?? [0, 0];
  const arms = (p: PoseDef) => p.arms ?? [-0.3, -0.3, 0.1, -0.1];

  r.body.rotation.x = mix((p) => p.bodyPitch ?? 0);
  r.body.position.y = mix((p) => (p.bodyPitch ? 0.24 : 0)); // deitado: o corpo fica rente ao chão, não enterrado
  r.hips.position.y = HIP_Y + mix((p) => p.hipsY ?? 0);
  r.torso.rotation.x = mix((p) => p.torso ?? 0);
  r.head.rotation.x = mix((p) => p.head ?? 0);
  r.legL.rotation.x = mix((p) => legs(p)[0]);
  r.legR.rotation.x = mix((p) => legs(p)[1]);
  r.armL.rotation.x = mix((p) => arms(p)[0]);
  r.armR.rotation.x = mix((p) => arms(p)[1]);
  r.armL.rotation.z = mix((p) => arms(p)[2]);
  r.armR.rotation.z = mix((p) => arms(p)[3]);
  r.head.rotation.y = 0;

  // Arma: interpola entre as posições das duas poses.
  const wa = WEAPON_AT[A.weapon ?? 'carry'], wb = WEAPON_AT[B.weapon ?? 'carry'];
  r.weapon.position.set(lerp(wa.p[0], wb.p[0], k), lerp(wa.p[1], wb.p[1], k), lerp(wa.p[2], wb.p[2], k));
  r.weapon.rotation.set(lerp(wa.r[0], wb.r[0], k), lerp(wa.r[1], wb.r[1], k), lerp(wa.r[2], wb.r[2], k));
  r.binoculars.visible = (k < 0.5 ? A : B).binoculars === true;
  r.shovel.visible = (k < 0.5 ? A : B).shovel === true;

  // Ciclos (a força acompanha a mistura da pose de destino).
  const cyc = B.cycle ?? A.cycle;
  const ph = t + phase;
  switch (cyc) {
    case 'walk':
    case 'run': {
      if (!moving) break;
      const sp = cyc === 'run' ? 11 : 7, amp = cyc === 'run' ? 0.8 : 0.5;
      const s = Math.sin(ph * sp);
      r.legL.rotation.x += s * amp;
      r.legR.rotation.x -= s * amp;
      r.armL.rotation.x -= s * amp * 0.4;
      r.hips.position.y += Math.abs(Math.cos(ph * sp)) * 0.05;
      break;
    }
    case 'crawl': {
      if (!moving) break;
      const s = Math.sin(ph * 4);
      r.armL.rotation.x += s * 0.35;
      r.armR.rotation.x -= s * 0.35;
      r.legL.rotation.z = Math.max(0, s) * 0.5;
      r.legR.rotation.z = -Math.max(0, -s) * 0.5;
      r.body.rotation.z = s * 0.05;
      break;
    }
    case 'dig': {
      const s = Math.sin(ph * 4.5);
      r.armL.rotation.x += s * 0.55;
      r.armR.rotation.x += s * 0.55;
      r.torso.rotation.x += s * 0.15;
      break;
    }
    case 'look': {
      // Respira e olha em volta, devagar.
      r.head.rotation.y = Math.sin(ph * 0.6) * 0.45 * (Math.sin(ph * 0.23) > 0 ? 1 : 0.3);
      r.torso.rotation.x += Math.sin(ph * 1.6) * 0.015;
      break;
    }
  }
  if (cyc !== 'crawl') { r.legL.rotation.z = 0; r.legR.rotation.z = 0; r.body.rotation.z = 0; }
}
