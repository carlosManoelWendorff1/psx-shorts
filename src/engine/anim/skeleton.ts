import * as THREE from 'three';

/**
 * Esqueleto do soldado (moderno ou português): só matemática, sem Object3D.
 * `solve(params)` devolve uma matriz por osso no espaço do modelo (origem nos pés, olhando para +z).
 * O Squad copia essas matrizes para grupos; o Army as multiplica nas instâncias (um InstancedMesh por parte).
 *
 * Braços: ombro → cotovelo → mão, resolvidos por IK de 2 ossos até um alvo (ex.: punho da arma).
 * Pernas: coxa → canela (joelho), por ângulos; depois o corpo "assenta" o pé mais baixo no chão.
 */

export const B = {
  pelvis: 0,
  torso: 1,
  head: 2,
  uArmL: 3,
  fArmL: 4,
  handL: 5,
  uArmR: 6,
  fArmR: 7,
  handR: 8,
  thighL: 9,
  shinL: 10,
  thighR: 11,
  shinR: 12,
  weapon: 13,
  bino: 14,
  shovel: 15,
  ramrod: 16,
  /** Objeto de mão: pistola (operadores), sabre (piratas), carga explosiva... */
  prop: 17,
} as const;
export type BoneName = keyof typeof B;
export const BONE_COUNT = 18;

/** Medidas do esqueleto (antes da escala de altura/porte da pessoa). */
export const DIM = {
  hipY: 0.82,
  hipX: 0.16,
  thigh: 0.4,
  /** Do joelho à sola. */
  shin: 0.42,
  shoulderX: 0.37,
  shoulderY: 0.68,
  neckY: 0.86,
  /** Ombro → cotovelo. */
  upper: 0.38,
  /** Cotovelo → centro da palma. */
  fore: 0.38,
};

export type V3 = [number, number, number];
/** Referenciais onde se prende um objeto ou um alvo de mão. */
export type Frame = 'root' | 'pelvis' | 'torso' | 'head';
/** Objetos podem também se prender à arma (ex.: vareta do arcabuz). */
export type AttachFrame = Frame | 'weapon';
export type ObjName = 'weapon' | 'bino' | 'shovel' | 'ramrod' | 'prop';
export const OBJS: ObjName[] = ['weapon', 'bino', 'shovel', 'ramrod', 'prop'];

/** Objeto preso a um referencial: posição + rotação (Euler YXZ: guinada, arfagem, rolagem). */
export interface Attach {
  f: AttachFrame;
  p: V3;
  r: V3;
}

/** Alvo de uma mão: um ponto num referencial ou num objeto (ex.: guarda-mão da arma). `pole`: para onde o cotovelo aponta (no tronco). */
export interface HandTarget {
  on: Frame | ObjName;
  p: V3;
  pole: V3;
}

export interface Params {
  /** Rotação do corpo inteiro (arfagem, guinada, rolagem) em torno de um pivô na altura `pivot`. */
  body: V3;
  pivot: number;
  /** Translação depois da rotação: [x, y, z]. */
  shift: V3;
  /** 0..1: quanto o pé/joelho mais baixo é assentado no chão (em pé, agachado). */
  snap: number;
  /** 0..1: deitado (o corpo acompanha a inclinação do terreno). */
  lie: number;
  /** Altura extra do quadril. */
  hip: number;
  pelvis: V3;
  torso: V3;
  head: V3;
  /** [arfagem da coxa, abertura da coxa, dobra do joelho]. Arfagem negativa = perna para a frente. */
  legL: V3;
  legR: V3;
  weapon: Attach;
  bino: Attach;
  shovel: Attach;
  ramrod: Attach;
  prop: Attach;
  /** Visibilidade (0..1, aparece acima de 0.5). */
  show: { bino: number; shovel: number; ramrod: number; prop: number };
  handL: HandTarget;
  handR: HandTarget;
}

// ---------- utilidades ----------

const _m = new THREE.Matrix4();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _q = new THREE.Quaternion();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _pa = new THREE.Vector3();
const _pb = new THREE.Vector3();
const _s = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);

function rot(out: THREE.Matrix4, r: V3, order: THREE.EulerOrder = 'YXZ'): THREE.Matrix4 {
  _e.set(r[0], r[1], r[2], order);
  return out.makeRotationFromEuler(_e);
}
function tr(out: THREE.Matrix4, x: number, y: number, z: number): THREE.Matrix4 {
  return out.makeTranslation(x, y, z);
}

export function attachMatrix(out: THREE.Matrix4, a: Attach, frame: THREE.Matrix4): THREE.Matrix4 {
  _e.set(a.r[0], a.r[1], a.r[2], 'YXZ');
  _q.setFromEuler(_e);
  _pa.set(a.p[0], a.p[1], a.p[2]);
  return out.multiplyMatrices(frame, _m.compose(_pa, _q, ONE));
}

/** Referenciais do corpo (sem braços), por cinemática direta. */
export interface Frames {
  root: THREE.Matrix4;
  pelvis: THREE.Matrix4;
  torso: THREE.Matrix4;
  head: THREE.Matrix4;
  thighL: THREE.Matrix4;
  shinL: THREE.Matrix4;
  thighR: THREE.Matrix4;
  shinR: THREE.Matrix4;
}

export function newFrames(): Frames {
  const m = () => new THREE.Matrix4();
  return { root: m(), pelvis: m(), torso: m(), head: m(), thighL: m(), shinL: m(), thighR: m(), shinR: m() };
}

const _a = new THREE.Matrix4();
const _b = new THREE.Matrix4();
const _v = new THREE.Vector3();
const FOOT_PTS = [new THREE.Vector3(0, -DIM.shin, -0.1), new THREE.Vector3(0, -DIM.shin, 0.22)];
const KNEE_PT = new THREE.Vector3(0, -0.04, 0.12);
/** Fundo do quadril (sentado no chão). */
const SEAT_PT = new THREE.Vector3(0, -0.1, -0.1);

/** Cinemática direta do tronco e pernas, já com o "assentar no chão". */
export function fk(p: Params, out: Frames): Frames {
  // Corpo: gira em torno do pivô e desloca.
  out.root.identity();
  const body = out.pelvis; // usa como temporário
  tr(body, p.shift[0], p.pivot + p.shift[1], p.shift[2]).multiply(rot(_a, p.body, 'XYZ')).multiply(tr(_b, 0, -p.pivot, 0));
  const bodyM = _m.copy(body);
  out.pelvis.copy(bodyM).multiply(tr(_a, 0, DIM.hipY + p.hip, 0)).multiply(rot(_b, p.pelvis));
  out.torso.copy(out.pelvis).multiply(rot(_a, p.torso));
  out.head.copy(out.torso).multiply(tr(_a, 0, DIM.neckY, 0)).multiply(rot(_b, p.head));
  const leg = (thigh: THREE.Matrix4, shin: THREE.Matrix4, x: number, l: V3) => {
    thigh.copy(out.pelvis).multiply(tr(_a, x, 0, 0)).multiply(rot(_b, [l[0], 0, l[1]], 'XYZ'));
    shin.copy(thigh).multiply(tr(_a, 0, -DIM.thigh, 0)).multiply(rot(_b, [l[2], 0, 0], 'XYZ'));
  };
  leg(out.thighL, out.shinL, -DIM.hipX, p.legL);
  leg(out.thighR, out.shinR, DIM.hipX, p.legR);

  if (p.snap > 0) {
    // Assenta no chão: o ponto mais baixo (calcanhar, ponta do pé ou joelho) vai para y = 0.
    let min = Infinity;
    for (const shin of [out.shinL, out.shinR]) {
      for (const fp of FOOT_PTS) min = Math.min(min, _v.copy(fp).applyMatrix4(shin).y);
      min = Math.min(min, _v.copy(KNEE_PT).applyMatrix4(shin).y);
    }
    min = Math.min(min, _v.copy(SEAT_PT).applyMatrix4(out.pelvis).y);
    const dy = -min * p.snap;
    _a.makeTranslation(0, dy, 0);
    for (const k of ['pelvis', 'torso', 'head', 'thighL', 'shinL', 'thighR', 'shinR'] as const) out[k].premultiply(_a);
  }
  return out;
}

function frameOf(fr: Frames, f: Frame): THREE.Matrix4 {
  return fr[f];
}

/** Matriz de um referencial, incluindo a arma (já calculada em `objs`). */
function attachFrame(fr: Frames, objs: Record<ObjName, THREE.Matrix4>, f: AttachFrame): THREE.Matrix4 {
  return f === 'weapon' ? objs.weapon : fr[f];
}

/** Calcula os objetos (arma primeiro, depois os que podem estar presos nela). */
function placeObjects(p: Params, fr: Frames, objs: Record<ObjName, THREE.Matrix4>): void {
  attachMatrix(objs.weapon, p.weapon.f === 'weapon' ? { ...p.weapon, f: 'root' } : p.weapon, attachFrame(fr, objs, p.weapon.f === 'weapon' ? 'root' : p.weapon.f));
  for (const k of OBJS) if (k !== 'weapon') attachMatrix(objs[k], p[k], attachFrame(fr, objs, p[k].f));
}

// ---------- IK de 2 ossos ----------

const _S = new THREE.Vector3();
const _T = new THREE.Vector3();
const _E = new THREE.Vector3();
const _H = new THREE.Vector3();
const _d = new THREE.Vector3();
const _pp = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _tmp = new THREE.Vector3();

/** Componente de `v` perpendicular a `axis` (unitário), normalizado; usa `fb` se degenerar. */
function perp(out: THREE.Vector3, v: THREE.Vector3, axis: THREE.Vector3, fb: THREE.Vector3): THREE.Vector3 {
  out.copy(v).addScaledVector(axis, -v.dot(axis));
  if (out.lengthSq() < 1e-8) out.copy(fb).addScaledVector(axis, -fb.dot(axis));
  return out.normalize();
}

/**
 * Resolve um braço: ombro S, alvo T e direção do cotovelo `pole` (espaço do modelo).
 * Escreve as matrizes do braço, antebraço e mão. Devolve o quanto faltou para alcançar (m).
 */
export function solveArm(S: THREE.Vector3, T: THREE.Vector3, pole: THREE.Vector3, upper: THREE.Matrix4, fore: THREE.Matrix4, hand: THREE.Matrix4): number {
  const L1 = DIM.upper, L2 = DIM.fore;
  _d.subVectors(T, S);
  const want = _d.length();
  const dist = Math.min(Math.max(want, 0.05), (L1 + L2) * 0.999);
  _d.normalize();
  const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  perp(_pp, pole, _d, _tmp.set(0, -1, 0));
  _E.copy(S).addScaledVector(_d, a).addScaledVector(_pp, h);
  _H.copy(S).addScaledVector(_d, dist);
  // Braço: osso ao longo de -y; o antebraço dobra para +z (lado oposto ao cotovelo).
  _y.subVectors(S, _E).normalize();
  _pp.negate();
  perp(_z, _pp, _y, _tmp.set(0, 0, 1));
  _x.crossVectors(_y, _z).normalize();
  upper.makeBasis(_x, _y, _z).setPosition(S);
  _y.subVectors(_E, _H).normalize();
  _z.crossVectors(_x, _y).normalize();
  fore.makeBasis(_x, _y, _z).setPosition(_E);
  hand.copy(fore).setPosition(_H);
  return Math.max(0, want - dist);
}

// ---------- solução completa ----------

const _fr = newFrames();
const _objs: Record<ObjName, THREE.Matrix4> = { weapon: new THREE.Matrix4(), bino: new THREE.Matrix4(), shovel: new THREE.Matrix4(), ramrod: new THREE.Matrix4(), prop: new THREE.Matrix4() };
const _pole = new THREE.Vector3();
const SHOULDER_L = new THREE.Vector3(-DIM.shoulderX, DIM.shoulderY, 0);
const SHOULDER_R = new THREE.Vector3(DIM.shoulderX, DIM.shoulderY, 0);

export function handTargetPoint(out: THREE.Vector3, t: HandTarget, fr: Frames, objs: Record<ObjName, THREE.Matrix4>): THREE.Vector3 {
  const m = t.on in objs ? objs[t.on as ObjName] : frameOf(fr, t.on as Frame);
  return out.set(t.p[0], t.p[1], t.p[2]).applyMatrix4(m);
}

/** Resultado de `solve`: matrizes por osso + erro de alcance das mãos (para testes). */
export interface Solved {
  bones: THREE.Matrix4[];
  reachL: number;
  reachR: number;
  /** 0..1: quanto o corpo está deitado (para acompanhar o terreno). */
  lie: number;
}

export function newSolved(): Solved {
  return { bones: Array.from({ length: BONE_COUNT }, () => new THREE.Matrix4()), reachL: 0, reachR: 0, lie: 0 };
}

/** Resolve a pose inteira: FK do corpo, objetos e IK dos braços. */
export function solve(p: Params, out: Solved): Solved {
  const fr = fk(p, _fr);
  const o = out.bones;
  out.lie = p.lie;
  o[B.pelvis].copy(fr.pelvis);
  o[B.torso].copy(fr.torso);
  o[B.head].copy(fr.head);
  o[B.thighL].copy(fr.thighL);
  o[B.shinL].copy(fr.shinL);
  o[B.thighR].copy(fr.thighR);
  o[B.shinR].copy(fr.shinR);
  placeObjects(p, fr, _objs);
  o[B.weapon].copy(_objs.weapon);
  o[B.bino].copy(_objs.bino);
  o[B.shovel].copy(_objs.shovel);
  o[B.ramrod].copy(_objs.ramrod);
  o[B.prop].copy(_objs.prop);
  if (p.show.bino < 0.5) o[B.bino].makeScale(0, 0, 0);
  if (p.show.shovel < 0.5) o[B.shovel].makeScale(0, 0, 0);
  if (p.show.ramrod < 0.5) o[B.ramrod].makeScale(0, 0, 0);
  if (p.show.prop < 0.5) o[B.prop].makeScale(0, 0, 0);

  const arm = (sh: THREE.Vector3, t: HandTarget, u: number, f: number, h: number) => {
    _S.copy(sh).applyMatrix4(fr.torso);
    handTargetPoint(_T, t, fr, _objs);
    _pole.set(t.pole[0], t.pole[1], t.pole[2]).transformDirection(fr.torso);
    return solveArm(_S, _T, _pole, o[u], o[f], o[h]);
  };
  out.reachR = arm(SHOULDER_R, p.handR, B.uArmR, B.fArmR, B.handR);
  out.reachL = arm(SHOULDER_L, p.handL, B.uArmL, B.fArmL, B.handL);
  return out;
}

// ---------- mistura de poses ----------

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerp3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

const _frA = newFrames();
const _frB = newFrames();
const _ma = new THREE.Matrix4();
const _mb = new THREE.Matrix4();
const _objA: Record<ObjName, THREE.Matrix4> = { weapon: new THREE.Matrix4(), bino: new THREE.Matrix4(), shovel: new THREE.Matrix4(), ramrod: new THREE.Matrix4(), prop: new THREE.Matrix4() };
const _objB: Record<ObjName, THREE.Matrix4> = { weapon: new THREE.Matrix4(), bino: new THREE.Matrix4(), shovel: new THREE.Matrix4(), ramrod: new THREE.Matrix4(), prop: new THREE.Matrix4() };

function blendAttach(a: Attach, b: Attach, k: number, fa: Frames, fb: Frames): Attach {
  if (a.f === b.f && a.f !== 'weapon') return { f: a.f, p: lerp3(a.p, b.p, k), r: lerp3(a.r, b.r, k) };
  if (a.f === 'weapon' && b.f === 'weapon') return { f: 'weapon', p: lerp3(a.p, b.p, k), r: lerp3(a.r, b.r, k) };
  // Referenciais diferentes: mistura no espaço do modelo (posição + quatérnio).
  attachMatrix(_ma, a, attachFrame(fa, _objA, a.f));
  attachMatrix(_mb, b, attachFrame(fb, _objB, b.f));
  _ma.decompose(_pa, _qa, _s);
  _mb.decompose(_pb, _qb, _s);
  _pa.lerp(_pb, k);
  _qa.slerp(_qb, k);
  _e.setFromQuaternion(_qa, 'YXZ');
  return { f: 'root', p: [_pa.x, _pa.y, _pa.z], r: [_e.x, _e.y, _e.z] };
}

function blendHand(a: HandTarget, b: HandTarget, k: number, fa: Frames, fb: Frames): HandTarget {
  const pole = lerp3(a.pole, b.pole, k);
  if (a.on === b.on) return { on: a.on, p: lerp3(a.p, b.p, k), pole };
  handTargetPoint(_pa, a, fa, _objA);
  handTargetPoint(_pb, b, fb, _objB);
  _pa.lerp(_pb, k);
  return { on: 'root', p: [_pa.x, _pa.y, _pa.z], pole };
}

/** Mistura duas poses (k = 0 → a, 1 → b). Ângulos interpolam; objetos e alvos das mãos misturam no espaço certo. */
export function blend(a: Params, b: Params, k: number): Params {
  if (k <= 0) return a;
  if (k >= 1) return b;
  fk(a, _frA);
  fk(b, _frB);
  placeObjects(a, _frA, _objA);
  placeObjects(b, _frB, _objB);
  return {
    body: lerp3(a.body, b.body, k),
    pivot: lerp(a.pivot, b.pivot, k),
    shift: lerp3(a.shift, b.shift, k),
    snap: lerp(a.snap, b.snap, k),
    lie: lerp(a.lie, b.lie, k),
    hip: lerp(a.hip, b.hip, k),
    pelvis: lerp3(a.pelvis, b.pelvis, k),
    torso: lerp3(a.torso, b.torso, k),
    head: lerp3(a.head, b.head, k),
    legL: lerp3(a.legL, b.legL, k),
    legR: lerp3(a.legR, b.legR, k),
    weapon: blendAttach(a.weapon, b.weapon, k, _frA, _frB),
    bino: blendAttach(a.bino, b.bino, k, _frA, _frB),
    shovel: blendAttach(a.shovel, b.shovel, k, _frA, _frB),
    ramrod: blendAttach(a.ramrod, b.ramrod, k, _frA, _frB),
    prop: blendAttach(a.prop, b.prop, k, _frA, _frB),
    show: { bino: lerp(a.show.bino, b.show.bino, k), shovel: lerp(a.show.shovel, b.show.shovel, k), ramrod: lerp(a.show.ramrod, b.show.ramrod, k), prop: lerp(a.show.prop, b.show.prop, k) },
    handL: blendHand(a.handL, b.handL, k, _frA, _frB),
    handR: blendHand(a.handR, b.handR, k, _frA, _frB),
  };
}
