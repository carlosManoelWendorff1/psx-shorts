import * as THREE from 'three';
import { solveMix } from './anim/animator';
import { fighterBody, soldierBody, type Body, type FighterKit, type Kit } from './anim/bodies';
import { POSE_LIB, RIFLE, type AnimCtx, type WeaponSpec } from './anim/poses';
import { B, BONE_COUNT, newSolved, type Solved } from './anim/skeleton';
import { box, merge } from './models';
import type { PsxMaterials } from './psx/materials';
import type { Traits } from './traits';

/**
 * Soldado articulado como objetos do Three (um grupo por osso), para grupos pequenos (Squad).
 * Toda a matemática fica em `anim/` (esqueleto com IK nos braços); aqui só copiamos as matrizes.
 * Origem nos pés, olhando para +z.
 */
export interface Rig {
  root: THREE.Group;
  /** Um grupo por osso (ver `B` em anim/skeleton), com matrizes no espaço do `root`. */
  bones: THREE.Group[];
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  handL: THREE.Group;
  handR: THREE.Group;
  weapon: THREE.Group;
  binoculars: THREE.Group;
  shovel: THREE.Group;
  /** Objeto de mão (pistola) e a ponta do seu cano. */
  prop: THREE.Group;
  propMuzzle: THREE.Vector3;
  /** Ponta do cano, no espaço da arma. */
  muzzle: THREE.Vector3;
  /** Centro do rosto, no espaço da cabeça. */
  face: THREE.Vector3;
  spec: WeaponSpec;
  H: number;
  solved: Solved;
}

/** Olhos caricatos: brancos grandes + pupilas. Retorna malhas prontas para pôr na cabeça. */
export function eyes(m: PsxMaterials, H: number, y: number, z: number, spread = 0.085): THREE.Mesh[] {
  const s = 0.085 * H;
  return [
    new THREE.Mesh(merge([box(s, s * 1.1, 0.03, -spread * H, y, z), box(s, s * 1.1, 0.03, spread * H, y, z)]), m.basic({ color: '#f2efe6' })),
    new THREE.Mesh(merge([box(s * 0.5, s * 0.6, 0.03, -spread * H, y - s * 0.1, z + 0.012), box(s * 0.5, s * 0.6, 0.03, spread * H, y - s * 0.1, z + 0.012)]), m.basic({ color: '#111111' })),
  ];
}

/** Monta um Rig a partir de um corpo dividido por osso. */
export function rigFromBody(body: Body, spec: WeaponSpec, H: number, tr: { build: number; height: number }): Rig {
  const root = new THREE.Group();
  const bones = Array.from({ length: BONE_COUNT }, () => {
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    root.add(g);
    return g;
  });
  for (const p of body.parts) bones[p.bone].add(new THREE.Mesh(p.geo, p.mat));
  root.scale.set(tr.build, tr.height, tr.build);
  const rig: Rig = {
    root,
    bones,
    pelvis: bones[B.pelvis],
    torso: bones[B.torso],
    head: bones[B.head],
    handL: bones[B.handL],
    handR: bones[B.handR],
    weapon: bones[B.weapon],
    binoculars: bones[B.bino],
    shovel: bones[B.shovel],
    prop: bones[B.prop],
    propMuzzle: (body.propMuzzle ?? new THREE.Vector3(0, 0, 0.3)).clone(),
    muzzle: body.muzzle.clone(),
    face: body.face.clone(),
    spec,
    H,
    solved: newSolved(),
  };
  setPose(rig, { from: 'idle', to: 'idle', k: 1, tauFrom: 0 }, { t: 0, ph: 0, dist: 0, moving: false, tau: 0, w: spec, H });
  return rig;
}

export function buildSoldierRig(m: PsxMaterials, camo: string, tr: Traits, kit: Kit | FighterKit = 'selva', patch?: string): Rig {
  if (kit === 'civil' || kit === 'pelado' || kit === 'boxe') return rigFromBody(fighterBody(m, tr, kit, camo), RIFLE, tr.head, tr);
  return rigFromBody(soldierBody(m, camo, tr, kit, patch), RIFLE, tr.head, tr);
}

/** Resolve a pose e copia as matrizes para os grupos dos ossos. */
export function setPose(r: Rig, mix: Parameters<typeof solveMix>[0], c: AnimCtx): Solved {
  solveMix(mix, c, r.solved);
  for (let i = 0; i < BONE_COUNT; i++) {
    r.bones[i].matrix.copy(r.solved.bones[i]);
    r.bones[i].matrixWorldNeedsUpdate = true;
  }
  return r.solved;
}

export const POSES = POSE_LIB;
export type PoseName = keyof typeof POSE_LIB;

/**
 * Compatibilidade com a API antiga: mistura `a` → `b` (k = 0..1) no instante t.
 * `moving` liga as passadas (aqui sem distância conhecida: usa uma velocidade de caminhada).
 */
export function applyPose(r: Rig, a: string, b: string, k: number, t: number, phase: number, moving: boolean): void {
  setPose(r, { from: a, to: b, k, tauFrom: t }, { t, ph: phase, dist: moving ? t * 1.3 : 0, moving, tau: t, w: r.spec, H: r.H });
}
