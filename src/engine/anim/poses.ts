import { DIM, type Attach, type HandTarget, type Params, type V3 } from './skeleton';

/**
 * Biblioteca de poses e animações do soldado. Cada pose é uma função do instante (ciclos) e devolve `Params`.
 *
 * - Ciclos de passada (walk/run/patrol/march/crawl) andam pela DISTÂNCIA percorrida, não pelo relógio:
 *   o pé de apoio fica parado no chão (sem patinar) e a passada para quando o grupo para.
 * - Clipes (reload, startled, deathBack/Knees/Side) andam por `tau` = segundos desde que a pose começou.
 * - A arma fica SEMPRE nas mãos (mão direita no punho, esquerda no guarda-mão) ou nas COSTAS, pela bandoleira.
 */

export interface WeaponSpec {
  kind: 'rifle' | 'arquebus';
  /** Distância do punho (origem da arma) até o guarda-mão, ao longo do cano. */
  guard: number;
  /** Ponta do cano (z local). */
  muzzle: number;
  /** Coronha (z local, negativo). */
  butt: number;
  /** Onde a arma fica nas costas (no tronco). */
  back: Attach;
}

export const RIFLE: WeaponSpec = {
  kind: 'rifle',
  guard: 0.3,
  muzzle: 0.68,
  butt: -0.42,
  // Diagonal nas costas, por cima da mochila, cano para cima sobre o ombro direito.
  back: { f: 'torso', p: [-0.06, 0.4, -0.53], r: [-1.1, Math.PI / 2, -Math.PI / 2] },
};

export const ARQUEBUS: WeaponSpec = {
  kind: 'arquebus',
  guard: 0.36,
  muzzle: 0.98,
  butt: -0.5,
  back: { f: 'torso', p: [-0.2, 0.3, -0.27], r: [-1.1, Math.PI / 2, -Math.PI / 2] },
};

export interface AnimCtx {
  /** Relógio (para respiração/olhar). */
  t: number;
  /** Desencontro por pessoa (segundos). */
  ph: number;
  /** Metros percorridos (dirige as passadas). */
  dist: number;
  moving: boolean;
  /** Segundos desde que a pose começou (clipes). */
  tau: number;
  w: WeaponSpec;
  /** Tamanho da cabeça (caricatura). */
  H: number;
  /** Mira (para a frente 7): guinada/arfagem da arma em relação ao corpo, radianos. */
  aimYaw?: number;
  aimPitch?: number;
  /** Coice 0..1. */
  recoil?: number;
  /** Sinal ±1 (lado do susto, lado da queda...). */
  side?: number;
}

export type PoseFn = (c: AnimCtx) => Params;

// ---------- utilidades ----------

const PI = Math.PI;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (k: number) => k * k * (3 - 2 * k);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const frac = (v: number) => v - Math.floor(v);

/** Interpola quadros-chave [tempo, valor[]] com suavização entre cada par. */
export function keys<T extends number[]>(tau: number, kf: [number, T][]): T {
  if (tau <= kf[0][0]) return kf[0][1];
  for (let i = 1; i < kf.length; i++) {
    if (tau <= kf[i][0]) {
      const [t0, a] = kf[i - 1], [t1, b] = kf[i];
      const k = smooth((tau - t0) / (t1 - t0));
      return a.map((v, j) => lerp(v, b[j], k)) as T;
    }
  }
  return kf[kf.length - 1][1];
}

const at = (on: HandTarget['on'], p: V3, pole: V3): HandTarget => ({ on, p, pole });
/** Mãos na arma: direita no punho, esquerda no guarda-mão. */
const gripR = (pole: V3 = [1, -1, -0.4]): HandTarget => at('weapon', [0, -0.02, 0], pole);
const gripL = (c: AnimCtx, pole: V3 = [-0.6, -1, -0.2]): HandTarget => at('weapon', [0, -0.03, c.w.guard], pole);
/** Braços soltos ao lado do corpo. */
const hangR = (): HandTarget => at('torso', [0.45, 0.02, 0.06], [0.15, 0, -1]);
const hangL = (): HandTarget => at('torso', [-0.45, 0.02, 0.06], [-0.15, 0, -1]);

function binoAttach(c: AnimCtx): Attach {
  return { f: 'head', p: [0, 0.25 * c.H, 0.18 * c.H + 0.08], r: [0, 0, 0] };
}

/** Pose base: em pé, arma em "pronto baixo" (diagonal à frente do corpo, nas duas mãos). */
export function base(c: AnimCtx): Params {
  return {
    body: [0, 0, 0],
    pivot: DIM.hipY,
    shift: [0, 0, 0],
    snap: 1,
    lie: 0,
    hip: 0,
    pelvis: [0, 0, 0],
    torso: [0, 0, 0],
    head: [0, 0, 0],
    legL: [0, 0.03, 0.04],
    legR: [0, -0.03, 0.04],
    weapon: lowReady(c),
    bino: binoAttach(c),
    shovel: { f: 'torso', p: [0.2, 0.3, -0.3], r: [0, 0, 0] },
    ramrod: { f: 'weapon', p: [0, -0.075, 0.42], r: [0, 0, 0] },
    // Objeto de mão guardado no coldre/cintura direita (aparece só nas poses que o usam).
    prop: { f: 'pelvis', p: [0.34, 0.02, 0.04], r: [-PI / 2, 0, 0] },
    show: { bino: 0, shovel: 0, ramrod: c.w.kind === 'arquebus' ? 1 : 0, prop: 0 },
    handL: gripL(c),
    handR: gripR(),
  };
}

/** Arma em "pronto baixo": punho na altura do quadril direito, cano para a frente-esquerda e para baixo. */
function lowReady(c: AnimCtx, down = 0.32): Attach {
  const g = c.w.kind === 'arquebus' ? 0.05 : 0;
  return { f: 'torso', p: [0.17 - g, 0.33 + g, 0.22], r: [down, -0.72, 0.15] };
}

/** Arma no ombro (mirando), no referencial do quadril (não gira com o tronco). */
function shouldered(c: AnimCtx, y = 0.62): Attach {
  const yaw = c.aimYaw ?? 0, pitch = c.aimPitch ?? 0, rc = c.recoil ?? 0;
  // Gira em torno do "bolso" do ombro para mirar sem tirar a coronha do lugar.
  const px = 0.16, pz = 0.36 - rc * 0.05;
  const cx = 0.2, cz = 0.02;
  const dx = px - cx, dz = pz - cz;
  const x = cx + dx * Math.cos(yaw) + dz * Math.sin(yaw);
  const z = cz - dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return { f: 'pelvis', p: [x, y + Math.sin(-pitch) * 0.3, z], r: [-pitch - rc * 0.12, yaw, 0] };
}

/** Pose que vira a arma para as costas e deixa as mãos livres. */
function slung(p: Params, c: AnimCtx): Params {
  p.weapon = { ...c.w.back };
  p.handL = hangL();
  p.handR = hangR();
  return p;
}

/** Respiração e um olhar lento em volta. */
function breathe(p: Params, c: AnimCtx, look = 1): Params {
  const ph = c.t + c.ph;
  p.torso[0] += Math.sin(ph * 1.6) * 0.012;
  p.head[1] += Math.sin(ph * 0.6) * 0.45 * look * (Math.sin(ph * 0.23) > 0 ? 1 : 0.3);
  return p;
}

// ---------- passada ----------

interface Gait {
  /** Amplitude da coxa (rad). */
  A: number;
  /** Dobra do joelho no balanço. */
  K: number;
  /** Comprimento de um ciclo completo (2 passos), em metros. */
  stride: number;
}

/** Comprimento de passada coerente com a geometria da perna: o pé de apoio não patina. */
export function strideFor(A: number): number {
  const L = DIM.thigh + DIM.shin;
  return 4 * L * Math.sin(A) * 0.94;
}

const WALK: Gait = { A: 0.36, K: 0.95, stride: strideFor(0.36) };
const PATROL: Gait = { A: 0.3, K: 0.8, stride: strideFor(0.3) };
const RUN: Gait = { A: 0.58, K: 1.7, stride: strideFor(0.58) };

/** Ângulos da perna num ponto u (0..1) do ciclo: apoio (0..0.5) linear de frente para trás; balanço com joelho dobrado. */
function legAt(u: number, g: Gait): V3 {
  if (u < 0.5) {
    const k = u / 0.5;
    return [-g.A + 2 * g.A * k, 0, 0.08 + Math.sin(k * PI) * 0.1];
  }
  const k = (u - 0.5) / 0.5;
  return [g.A - 2 * g.A * smooth(k), 0, 0.1 + Math.sin(k * PI) * g.K];
}

function stride(p: Params, c: AnimCtx, g: Gait): Params {
  if (!c.moving) return p;
  const u = frac(c.dist / g.stride + c.ph * 0.37);
  const l = legAt(u, g), r = legAt(frac(u + 0.5), g);
  p.legL = [p.legL[0] + l[0], p.legL[1], p.legL[2] + l[2]];
  p.legR = [p.legR[0] + r[0], p.legR[1], p.legR[2] + r[2]];
  const s = Math.sin(u * 2 * PI);
  p.pelvis[1] += s * 0.1; // quadril gira com a passada
  p.torso[1] -= s * 0.14; // tronco compensa
  p.torso[2] += Math.cos(u * 4 * PI) * 0.02;
  return p;
}

/** Braço livre balançando oposto à perna (para quem anda com a arma no ombro). */
function swingArm(c: AnimCtx, g: Gait, side: 1 | -1): HandTarget {
  const u = c.moving ? frac(c.dist / g.stride + c.ph * 0.37) : 0;
  const s = c.moving ? Math.sin(u * 2 * PI) * side : 0;
  return at('torso', [0.45 * side, 0.06 + Math.abs(s) * 0.05, 0.06 + s * 0.28], [0.15 * side, 0, -1]);
}

// ---------- corpo deitado ----------

function lying(p: Params, chestUp = 0.25): Params {
  p.body = [PI / 2 - 0.05, 0, 0];
  p.pivot = DIM.hipY;
  p.shift = [0, -(DIM.hipY - 0.2), 0];
  p.snap = 0;
  p.lie = 1;
  p.torso = [-chestUp, 0, 0];
  p.head = [-1.05, 0, 0];
  p.legL = [0.05, 0.12, 0.05];
  p.legR = [0.05, -0.12, 0.05];
  return p;
}

/** Arma à frente de quem está deitado, no referencial raiz (aponta para a frente de verdade). */
function proneWeapon(c: AnimCtx, raised: number): Attach {
  const yaw = c.aimYaw ?? 0, pitch = c.aimPitch ?? 0, rc = c.recoil ?? 0;
  const back = c.w.kind === 'arquebus' ? 0.06 : 0;
  return { f: 'root', p: [0.15, 0.22 + raised * 0.14, 0.84 - back - rc * 0.05], r: [-pitch - rc * 0.1 + (1 - raised) * 0.05, yaw, 0] };
}

// ---------- poses de joelho ----------

function kneel(p: Params): Params {
  p.legL = [-1.35, 0.12, 1.5];
  p.legR = [0.35, -0.06, 1.95];
  p.pelvis = [0, 0.2, 0];
  p.torso = [0.12, -0.2, 0];
  p.head = [0, 0, 0];
  return p;
}


/** Guarda de luta: punhos no rosto, base aberta, gingado. A arma (se houver) some. */
function guardPose(c: AnimCtx): Params {
  const p = base(c);
  p.weapon = { f: 'torso', p: [0, -5, 0], r: [0, 0, 0] };
  const b = Math.sin((c.t + c.ph) * 5);
  p.legL = [-0.35, 0.18, 0.45];
  p.legR = [0.2, -0.18, 0.4];
  p.shift = [0, -0.08 + Math.abs(b) * 0.04, 0];
  p.pelvis = [0, 0.35, 0];
  p.torso = [0.12, -0.3, 0];
  p.head = [0.12, 0.25, 0];
  p.handL = at('torso', [-0.14, 1.02 + b * 0.02, 0.4], [-1, -0.6, -0.3]);
  p.handR = at('torso', [0.2, 0.96 - b * 0.02, 0.3], [1, -0.6, -0.3]);
  return p;
}

// ---------- clipes ----------

/** Recarga do arcabuz (~6,4 s): apoia a coronha no chão, pólvora, bala, vareta (3 socadas), devolve a vareta e ergue. */
const RELOAD_T = 6.4;
function reloadArquebus(c: AnimCtx): Params {
  const p = base(c);
  const tau = c.tau % (RELOAD_T + 0.6);
  // Arma em pé: coronha no chão à frente-esquerda, cano para cima (referencial raiz).
  const W: V3 = [-0.12, 0.56, 0.42];
  const up: Attach = { f: 'root', p: W, r: [-PI / 2 + 0.06, 0.25, 0] };
  const ready = lowReady(c);
  const k = keys(tau, [[0, [0]], [0.7, [1]], [5.5, [1]], [6.2, [0]]])[0];
  p.weapon = k >= 1 ? up : k <= 0 ? ready : { ...up, p: [lerp(0.2, W[0], k), lerp(0.3 + 0.82, W[1], k), lerp(0.24, W[2], k)], f: 'root', r: [lerp(0.32, up.r[0], k), lerp(-0.62, up.r[1], k), lerp(0.15, 0, k)] };
  // Pontos no referencial da arma (z = ao longo do cano, para cima; y+ = para o lado do corpo).
  const m = c.w.muzzle;
  const muzzle: V3 = [0.02, 0.06, m + 0.05];
  const pouch: V3 = [0.34, 0.26, 0.4];
  const flask: V3 = [0.12, 0.24, 0.46];
  // Vareta: guardada sob o cano (y -0.075, z 0.42) → sai pela boca → dentro do cano, 3 socadas → volta.
  const rod = keys(tau, [
    [2.3, [-0.075, 0.42]], [2.9, [-0.075, m + 0.5]], [3.1, [0, m + 0.5]], [3.35, [0, m + 0.05]],
    [3.6, [0, m + 0.3]], [3.85, [0, m + 0.02]], [4.1, [0, m + 0.3]], [4.35, [0, m]],
    [4.7, [0, m + 0.5]], [4.9, [-0.075, m + 0.5]], [5.4, [-0.075, 0.42]],
  ]);
  p.ramrod = { f: 'weapon', p: [0, rod[0], rod[1]], r: [0, 0, 0] };
  // A mão segura a vareta perto da ponta de cima, sem subir além do alcance.
  const rodTop: V3 = [0, rod[0] + 0.03, Math.min(rod[1] + 0.4, m + 0.28)];
  // Mão esquerda segura o cano; a direita trabalha (tudo no referencial da arma, então nada escorrega).
  p.handL = at('weapon', keys(tau, [[0, [0, -0.03, c.w.guard]], [0.7, [-0.02, 0.04, 0.62]], [5.5, [-0.02, 0.04, 0.62]], [6.2, [0, -0.03, c.w.guard]]] as [number, V3][]), [-1, -0.6, 0]);
  const hr = tau >= 2.3 && tau <= 5.4 ? rodTop : keys(tau, [
    [0, [0, -0.02, 0]], [0.7, [0.1, 0.1, 0.5]],
    [1.0, flask], [1.3, muzzle], [1.8, muzzle], // pólvora
    [2.0, pouch], [2.2, muzzle], // bala
    [2.3, [0, 0.0, 0.85]], // pega a vareta
    [5.4, [0, -0.04, 0.85]], [5.6, [0.05, 0.08, 0.3]], [6.2, [0, -0.02, 0]],
  ] as [number, V3][]);
  p.handR = at('weapon', hr, [1, -0.5, -0.3]);
  // Olha para a boca do cano; o tronco se curva um pouco.
  const bend = keys(tau, [[0, [0]], [0.7, [1]], [5.5, [1]], [6.2, [0]]])[0];
  p.torso = [0.12 * bend, 0.25 * bend, 0];
  p.head = [0.35 * bend, -0.2 * bend, 0];
  p.legL = [-0.15 * bend, 0.08, 0.15 * bend];
  return breathe(p, c, 0.1);
}

/** Troca de carregador (fuzil, ~2,6 s). */
function reloadRifle(c: AnimCtx): Params {
  const p = base(c);
  const tau = c.tau % 3.2;
  const tilt = keys(tau, [[0, [0]], [0.3, [1]], [2.3, [1]], [2.7, [0]]])[0];
  p.weapon = { ...lowReady(c), r: [0.1, -0.3, 0.6 * tilt] };
  p.weapon.p = [0.16, 0.42, 0.3];
  const hand = keys(tau, [[0.3, [0]], [0.7, [1]], [1.2, [1]], [1.6, [0]], [2.3, [0]]])[0];
  const mag: V3 = [0, -0.16, 0.12];
  p.handL = hand > 0.01 ? at('root', [lerp(0.02, -0.22, hand), lerp(1.05, 0.95, hand), lerp(0.45, 0.25, hand)], [-0.6, -1, -0.2]) : at('weapon', mag, [-0.6, -1, -0.2]);
  if (tau > 2.3) p.handL = gripL(c);
  p.head = [0.4 * tilt, 0, 0];
  return p;
}

/** Susto: encolhe, vira de lado e levanta a arma. */
function startled(c: AnimCtx): Params {
  const side = c.side ?? 1;
  const tau = c.tau;
  const p = base(c);
  const flinch = keys(tau, [[0, [0]], [0.12, [1]], [0.5, [0.4]], [1.2, [0.15]]])[0];
  const turn = keys(tau, [[0.1, [0]], [0.75, [1]]])[0];
  const raise = keys(tau, [[0.3, [0]], [0.9, [1]]])[0];
  p.body = [0, side * 1.1 * turn, 0];
  p.legL = [-0.45 * flinch, 0.1, 0.9 * flinch];
  p.legR = [-0.3 * flinch, -0.1, 0.7 * flinch];
  p.torso = [-0.18 * flinch + 0.05, 0, 0];
  p.head = [-0.15 * flinch, side * 0.5 * (1 - turn) + side * 0.25 * flinch, 0];
  const aim = shouldered(c);
  const low = lowReady(c);
  // Mistura simples da arma: pronto baixo → ombro.
  if (raise >= 1) p.weapon = aim;
  else if (raise > 0) {
    p.weapon = { f: 'pelvis', p: [lerp(low.p[0], aim.p[0], raise), lerp(low.p[1] + 0.05, aim.p[1], raise), lerp(low.p[2], aim.p[2], raise)], r: [lerp(low.r[0], aim.r[0], raise), lerp(low.r[1], aim.r[1], raise), lerp(low.r[2], 0, raise)] };
  }
  p.torso[1] += 0.4 * raise;
  p.head[1] -= 0.4 * raise;
  return p;
}

type DeathKind = 'back' | 'knees' | 'side';

/** Morte (clipe que termina deitado). A arma cai no chão. */
function death(kind: DeathKind) {
  return (c: AnimCtx): Params => {
    const tau = c.tau;
    const side = c.side ?? 1;
    const p = base(c);
    p.handL = at('torso', [-0.75, 0.55, 0.2], [-0.3, -1, -0.5]);
    p.handR = at('torso', [0.75, 0.55, 0.2], [0.3, -1, -0.5]);
    const drop = keys(tau, [[0, [0, 1.1, 0.35, 0.2, -0.6, 0.15]], [0.25, [0.3, 1.15, 0.45, -0.5, -0.6, 0.4]], [0.75, [0.65 * side, 0.06, 0.3, 0, 0.5, PI / 2]]]);
    p.weapon = { f: 'root', p: [drop[0], drop[1], drop[2]], r: [drop[3], drop[4], drop[5]] };
    p.show.ramrod = c.w.kind === 'arquebus' ? 1 : 0;
    if (kind === 'back') {
      const fall = keys(tau, [[0.1, [0]], [0.9, [1]]])[0];
      const jolt = keys(tau, [[0, [0]], [0.1, [1]], [0.6, [0]]])[0];
      p.body = [-fall * (PI / 2 - 0.04), 0, 0];
      p.pivot = 0.2;
      p.shift = [0, 0, -0.15 * fall];
      p.snap = 1 - fall;
      p.lie = fall;
      p.torso = [-0.3 * jolt - 0.1 * fall, 0, 0];
      p.head = [-0.4 * jolt + 0.2 * fall, 0.3 * fall * side, 0];
      p.legL = [-0.2 * fall, 0.15, 0.6 * jolt + 0.3 * fall];
      p.legR = [0.1 * fall, -0.1, 0.2 * jolt + 0.1 * fall];
      p.handL = at('torso', [-0.8, 0.9 - 0.2 * fall, 0.1], [-0.3, -1, -0.5]);
      p.handR = at('torso', [0.8, 0.9 - 0.4 * fall, 0.2], [0.3, -1, -0.5]);
    } else if (kind === 'knees') {
      const kn = keys(tau, [[0, [0]], [0.45, [1]]])[0];
      const fall = keys(tau, [[0.75, [0]], [1.4, [1]]])[0];
      p.legL = [lerp(0, -0.1, kn), 0.1, lerp(0, 1.55, kn) - 1.1 * fall];
      p.legR = [lerp(0, 0.05, kn), -0.1, lerp(0, 1.6, kn) - 1.1 * fall];
      p.torso = [0.35 * kn, 0, 0.1 * kn];
      p.head = [0.4 * kn, 0, 0.2 * kn];
      p.body = [fall * (PI / 2 - 0.08), 0, 0];
      p.pivot = 0.12;
      p.snap = 1 - fall;
      p.shift = [0, 0, 0.1 * fall];
      p.lie = fall;
      p.handL = at('torso', [-0.35, 0.2, 0.3 + 0.2 * fall], [-0.3, -0.2, -1]);
      p.handR = at('torso', [0.35, 0.2, 0.3 + 0.2 * fall], [0.3, -0.2, -1]);
    } else {
      const tw = keys(tau, [[0, [0]], [0.25, [1]]])[0];
      const fall = keys(tau, [[0.15, [0]], [0.95, [1]]])[0];
      p.body = [0, 0.4 * tw * side, fall * (PI / 2 - 0.1) * side];
      p.pivot = 0.22;
      p.snap = 1 - fall;
      p.lie = fall;
      p.torso = [0.15, 0.3 * tw * side, 0.15 * side];
      p.head = [0.1, 0.4 * side * fall, 0.25 * side];
      p.legL = [-0.5 * tw, 0.1, 0.8 * tw];
      p.legR = [-0.1, -0.1, 0.3];
      p.handL = at('torso', [-0.5, 0.75, 0.45], [-0.3, -1, -0.5]);
      p.handR = at('torso', [0.6, 0.15, 0.4], [0.3, -1, -0.5]);
    }
    return p;
  };
}

// ---------- a biblioteca ----------

export const POSE_LIB: Record<string, PoseFn> = {
  /** Parado, respirando, arma em "pronto baixo". */
  idle: (c) => breathe(base(c), c),
  /** Parado varrendo o horizonte com a cabeça e o tronco (vigia). */
  lookAround: (c) => {
    const p = base(c);
    const ph = c.t + c.ph;
    // Varre o horizonte: para, olha de um lado, depois do outro.
    const sweep = Math.sin(ph * 0.45) + 0.35 * Math.sin(ph * 1.1);
    p.head[1] = sweep * 0.75;
    p.torso[1] = sweep * 0.25;
    p.head[0] = -0.05 + Math.sin(ph * 0.3) * 0.08;
    p.legL[2] += Math.max(0, Math.sin(ph * 0.2)) * 0.15; // apoia o peso numa perna
    return p;
  },
  /** Andando (passada pela distância percorrida). */
  walk: (c) => stride(breathe(base(c), c, 0.25), c, WALK),
  /** Patrulha: anda devagar com a arma baixa, olhando para os lados. */
  patrol: (c) => {
    const p = stride(base(c), c, PATROL);
    p.weapon = lowReady(c, 0.45);
    const ph = c.t + c.ph;
    p.head[1] += Math.sin(ph * 0.5) * 0.6;
    return p;
  },
  /** Marcha com o arcabuz no ombro (portugueses): mão direita na coronha, esquerda balança. */
  march: (c) => {
    const p = stride(base(c), c, WALK);
    p.weapon = { f: 'torso', p: [0.36, 0.5, 0.26], r: [-0.6, PI, 0] };
    p.handR = at('weapon', [0, -0.02, 0], [1, -0.4, -0.6]);
    p.handL = swingArm(c, WALK, -1);
    return p;
  },
  /** Correndo, tronco inclinado, arma junto ao peito. */
  run: (c) => {
    const p = stride(base(c), c, RUN);
    p.torso[0] += 0.28;
    p.head[0] -= 0.2;
    p.weapon = { f: 'torso', p: [0.16, 0.42, 0.28], r: [-0.2, -0.75, 0.3] };
    return p;
  },
  /** Agachado num joelho, respirando. */
  crouch: (c) => breathe(kneel(base(c)), c),
  /** Em pé mirando, arma no ombro (segue aimYaw/aimPitch). */
  aim: (c) => {
    const p = base(c);
    p.torso = [0.02, 0.42 + (c.aimYaw ?? 0) * 0.6, 0];
    p.head = [0.12, -0.42, 0.08];
    p.legL = [-0.15, 0.12, 0.12];
    p.legR = [0.12, -0.08, 0.06];
    p.weapon = shouldered(c);
    p.handR = gripR([1, -0.4, -0.3]);
    p.handL = gripL(c, [-0.2, -1, 0]);
    return p;
  },
  /** Ajoelhado mirando. */
  crouchAim: (c) => {
    const p = kneel(base(c));
    p.torso = [0.08, 0.42 + (c.aimYaw ?? 0) * 0.6, 0];
    p.head = [0.12, -0.4, 0.08];
    p.weapon = shouldered(c, 0.62);
    p.handR = gripR([1, -0.4, -0.3]);
    p.handL = gripL(c, [-0.2, -1, 0]);
    return p;
  },
  /** Deitado, arma à frente, sem mirar. */
  prone: (c) => {
    const p = lying(base(c), 0.18);
    p.weapon = proneWeapon(c, 0);
    p.handR = gripR([1, -0.2, -0.3]);
    p.handL = gripL(c, [-1, -0.4, 0]);
    return breathe(p, c, 0.5);
  },
  /** Deitado mirando (atirador). */
  proneAim: (c) => {
    const p = lying(base(c), 0.3);
    p.head = [-1.15, 0, 0.12];
    p.weapon = proneWeapon(c, 1);
    p.handR = gripR([1, -0.2, -0.3]);
    p.handL = gripL(c, [-1, -0.4, 0]);
    return p;
  },
  /** Rastejando (anda com o `move`). */
  crawl: (c) => {
    const p = lying(base(c), 0.15);
    p.weapon = proneWeapon(c, 0);
    p.handR = gripR([1, -0.2, -0.3]);
    p.handL = gripL(c, [-1, -0.4, 0]);
    if (c.moving) {
      // Rastejo: puxa uma perna dobrada para o lado enquanto a outra empurra; o corpo balança.
      const u = frac(c.dist / 0.7 + c.ph * 0.37);
      const s = Math.sin(u * 2 * PI);
      p.legL = [0.05, 0.12 + Math.max(0, s) * 0.7, 0.05 + Math.max(0, s) * 1.3];
      p.legR = [0.05, -0.12 - Math.max(0, -s) * 0.7, 0.05 + Math.max(0, -s) * 1.3];
      p.body[2] = s * 0.06;
      p.weapon.p[2] += s * 0.04;
      p.weapon.p[0] += s * 0.02;
    }
    return p;
  },
  /** Ajoelhado olhando de binóculo; fuzil nas costas. */
  binoculars: (c) => {
    const p = slung(kneel(base(c)), c);
    p.torso = [0.05, 0, 0];
    p.head = [-0.05, 0, 0];
    p.show.bino = 1;
    p.handL = at('bino', [-0.07, -0.06, 0.02], [-0.6, -1, -0.2]);
    p.handR = at('bino', [0.07, -0.06, 0.02], [0.6, -1, -0.2]);
    const ph = c.t + c.ph;
    p.head[1] = Math.sin(ph * 0.35) * 0.25; // varre devagar
    return p;
  },
  /** Deitado olhando de binóculo. */
  proneBinoculars: (c) => {
    const p = slung(lying(base(c), 0.35), c);
    p.head = [-1.2, 0, 0];
    p.show.bino = 1;
    p.handL = at('bino', [-0.07, -0.06, 0.02], [-1, -0.4, 0]);
    p.handR = at('bino', [0.07, -0.06, 0.02], [1, -0.4, 0]);
    const ph = c.t + c.ph;
    p.head[1] = Math.sin(ph * 0.35) * 0.2;
    return p;
  },
  /** Cavando com a pá em ciclo (finca, empurra, joga a terra). */
  dig: (c) => {
    const p = slung(base(c), c);
    p.show.shovel = 1;
    // Ciclo da pá: finca → empurra com o corpo → ergue → joga a terra de lado.
    const u = frac((c.t + c.ph) * 0.55);
    const k = keys(u, [
      [0, [1.0, 0.35, 0.38, 0, 0.55]],
      [0.3, [1.3, 0.22, 0.46, 0, 0.75]],
      [0.55, [0.85, 0.42, 0.3, 0, 0.6]],
      [0.75, [0.5, 0.5, 0.28, -0.7, 0.35]],
      [1, [1.0, 0.35, 0.38, 0, 0.55]],
    ]);
    p.shovel = { f: 'pelvis', p: [0.12, k[1], k[2]], r: [k[0], k[3], 0] };
    p.torso = [k[4], 0, 0];
    p.head = [-0.3, 0, 0];
    p.legL = [-0.45, 0.2, 0.75];
    p.legR = [0.15, -0.2, 0.55];
    p.handR = at('shovel', [0, 0, 0.04], [1, -0.5, -0.4]);
    p.handL = at('shovel', [0, 0, 0.32], [-1, -0.6, -0.2]);
    return p;
  },
  /** Sentado no chão, arma nas costas. */
  sit: (c) => {
    const p = slung(base(c), c);
    p.legL = [-2.15, 0.28, 1.55];
    p.legR = [-2.15, -0.28, 1.55];
    p.torso = [0.22, 0, 0];
    p.handL = at('pelvis', [-0.2, 0.22, 0.42], [-0.6, -0.4, -1]);
    p.handR = at('pelvis', [0.2, 0.22, 0.42], [0.6, -0.4, -1]);
    return breathe(p, c, 0.6);
  },
  /** Braço erguido (sinal genérico). */
  signal: (c) => {
    const p = slung(base(c), c);
    p.handR = at('torso', [0.42, 1.4, 0.1], [1, 0, -0.3]);
    return breathe(p, c, 0.3);
  },
  /** "Alto!": punho fechado erguido, cotovelo em 90°. */
  signalStop: (c) => {
    const p = slung(base(c), c);
    p.handR = at('torso', [0.72, 1.05, 0.08], [1, -1, 0]);
    p.head = [0, 0.15, 0];
    return p;
  },
  /** "Avançar": braço vai de cima/trás para apontar à frente, repetido. */
  signalAdvance: (c) => {
    const p = slung(base(c), c);
    const u = frac((c.tau + c.ph * 0.1) / 1.3);
    const k = keys(u, [[0, [0]], [0.35, [1]], [0.6, [1]], [1, [0]]])[0];
    p.handR = at('torso', [lerp(0.5, 0.42, k), lerp(1.25, 0.85, k), lerp(-0.05, 0.75, k)], [1, -0.3, -0.6]);
    p.torso[0] = 0.05 * k;
    return p;
  },
  /** "Abaixar": braço estendido ao lado, palma para baixo, bombeando. */
  signalDown: (c) => {
    const p = slung(base(c), c);
    const s = Math.sin((c.tau + c.ph) * 5);
    p.handR = at('torso', [0.8, 0.62 + s * 0.14, 0.32], [0.3, -0.2, -1]);
    p.torso = [0.06, 0, 0.04];
    p.head = [0.05, 0.3, 0];
    return p;
  },
  /** Rendição: arma largada no chão à frente, mãos para cima, cabeça baixa. */
  surrender: (c) => {
    const p = base(c);
    p.weapon = { f: 'root', p: [0.25, 0.05, 0.75], r: [0, 0.4, PI / 2] };
    p.show.ramrod = 0;
    const s = Math.sin((c.t + c.ph) * 2.2) * 0.03;
    p.handR = at('torso', [0.42, 1.38 + s, 0.12], [1, 0, -0.3]);
    p.handL = at('torso', [-0.42, 1.38 - s, 0.12], [-1, 0, -0.3]);
    p.head = [0.3, 0, 0];
    p.torso = [0.06, 0, 0];
    return p;
  },
  /** Grito de guerra: arma erguida acima da cabeça com as duas mãos, pulando. */
  cheer: (c) => {
    const p = base(c);
    const u = frac((c.t + c.ph) * 1.4);
    const up = Math.sin(u * PI);
    p.weapon = { f: 'torso', p: [0.25, 0.98 + up * 0.08, 0.36], r: [0, -PI / 2, 0] };
    p.handR = gripR([1, 0, -0.3]);
    p.handL = gripL(c, [-1, 0, -0.3]);
    p.head = [-0.35, 0, 0];
    p.shift = [0, up * 0.08, 0];
    return p;
  },
  /** Remando sentado no bote: puxa o remo (mãos à frente → peito), tronco vai e volta. */
  row: (c) => {
    const p = slung(base(c), c);
    p.legL = [-1.6, 0.2, 1.2];
    p.legR = [-1.6, -0.2, 1.2];
    p.shift = [0, -0.42, 0];
    const u = frac((c.t + c.ph * 0.2) / 2.2);
    const k = u < 0.55 ? smooth(u / 0.55) : 1 - smooth((u - 0.55) / 0.45);
    p.torso = [lerp(0.55, -0.15, k), 0, 0];
    p.handR = at('torso', [0.3, lerp(0.75, 0.45, k), lerp(0.75, 0.3, k)], [1, -0.4, -0.6]);
    p.handL = at('torso', [-0.3, lerp(0.75, 0.45, k), lerp(0.75, 0.3, k)], [-1, -0.4, -0.6]);
    return p;
  },
  /** Nado de combate: deitado na água, braçada lateral discreta e pernada; arma nas costas. */
  swim: (c) => {
    const p = slung(lying(base(c), 0.3), c);
    p.shift = [0, -(DIM.hipY - 0.05), 0];
    const u = frac((c.t + c.ph) / 1.8);
    const a = Math.sin(u * 2 * PI);
    p.handR = at('torso', [0.35 + Math.max(0, a) * 0.2, 0.6 + a * 0.35, 0.45], [1, 0, -0.5]);
    p.handL = at('torso', [-0.35 - Math.max(0, -a) * 0.2, 0.6 - a * 0.35, 0.45], [-1, 0, -0.5]);
    const kick = Math.sin((c.t + c.ph) * 7) * 0.22;
    p.legL = [0.05 + kick, 0.1, 0.2];
    p.legR = [0.05 - kick, -0.1, 0.2];
    p.head = [-1.25, 0, 0];
    return p;
  },
  /** Escalando (casco, muro): de frente para a parede, mãos alternando acima da cabeça e pés subindo. */
  climb: (c) => {
    const p = slung(base(c), c);
    const u = frac((c.t + c.ph) / 1.6);
    const s = Math.sin(u * 2 * PI);
    p.handR = at('torso', [0.3, 1.2 + s * 0.22, 0.3], [1, -0.3, -0.6]);
    p.handL = at('torso', [-0.3, 1.2 - s * 0.22, 0.3], [-1, -0.3, -0.6]);
    p.legL = [-0.9 - Math.max(0, s) * 0.5, 0.12, 1.2 + Math.max(0, s) * 0.5];
    p.legR = [-0.9 - Math.max(0, -s) * 0.5, -0.12, 1.2 + Math.max(0, -s) * 0.5];
    p.torso = [0.12, 0, 0];
    p.head = [-0.35, 0, 0];
    return p;
  },
  /** Pilha de entrada tática: joelhos dobrados, tronco à frente, fuzil no ombro apontado baixo. */
  stack: (c) => {
    const p = base(c);
    p.legL = [-0.45, 0.12, 0.7];
    p.legR = [-0.2, -0.1, 0.6];
    p.shift = [0, -0.14, 0];
    p.torso = [0.32, 0.38 + (c.aimYaw ?? 0) * 0.6, 0];
    p.head = [-0.15, -0.38, 0.06];
    p.weapon = shouldered({ ...c, aimPitch: (c.aimPitch ?? 0) - 0.25 }, 0.6);
    p.handR = gripR([1, -0.4, -0.3]);
    p.handL = gripL(c, [-0.2, -1, 0]);
    return p;
  },
  /** Pistola nas duas mãos, à altura dos olhos (fuzil nas costas). Mira com aimYaw/aimPitch. */
  pistolAim: (c) => {
    const p = slung(base(c), c);
    const yaw = c.aimYaw ?? 0, pitch = c.aimPitch ?? 0, rc = c.recoil ?? 0;
    p.legL = [-0.2, 0.14, 0.2];
    p.legR = [0.15, -0.1, 0.15];
    p.torso = [0.08, yaw * 0.6, 0];
    p.head = [0.05, yaw * 0.3, 0];
    p.show.prop = 1;
    p.prop = { f: 'pelvis', p: [0.05 + Math.sin(yaw) * 0.55, 0.98 + Math.sin(-pitch) * 0.4 + rc * 0.04, 0.2 + Math.cos(yaw) * 0.42], r: [-pitch - rc * 0.35, yaw, 0] };
    p.handR = at('prop', [0, -0.02, 0], [1, -0.6, -0.4]);
    p.handL = at('prop', [-0.035, -0.035, 0.02], [-1, -0.6, -0.2]);
    return p;
  },
  /** Plantando a carga numa parede/casco à frente: agachado, as duas mãos empurram o bloco. */
  plant: (c) => {
    const p = slung(base(c), c);
    p.legL = [-0.7, 0.14, 1.1];
    p.legR = [-0.3, -0.1, 0.8];
    p.shift = [0, -0.2, 0];
    p.torso = [0.25, 0, 0];
    p.head = [0.1, 0, 0];
    const k = smooth(clamp01(c.tau / 1.6));
    p.show.shovel = 1;
    p.shovel = { f: 'torso', p: [0, 0.55, lerp(0.35, 0.62, k)], r: [0, 0, 0] };
    p.handR = at('shovel', [0.14, 0, -0.04], [1, -0.6, -0.4]);
    p.handL = at('shovel', [-0.14, 0, -0.04], [-1, -0.6, -0.4]);
    return p;
  },
  /** Pirata atacando de sabre: ergue acima do ombro e corta na diagonal, em ciclo. Mosquete nas costas. */
  sabre: (c) => {
    const p = slung(base(c), c);
    p.show.prop = 1;
    p.show.ramrod = 0;
    const u = frac((c.t + c.ph) / 1.3);
    const k = keys(u, [[0, [0]], [0.45, [0]], [0.62, [1]], [0.8, [1]], [1, [0]]])[0];
    p.prop = { f: 'torso', p: [lerp(0.45, -0.1, k), lerp(1.1, 0.35, k), lerp(-0.05, 0.5, k)], r: [lerp(-1.2, 1.3, k), lerp(0.2, -0.5, k), 0] };
    p.handR = at('prop', [0, 0, 0], [1, -0.3, -0.6]);
    p.torso = [lerp(-0.05, 0.25, k), lerp(0.35, -0.3, k), 0];
    p.head = [-0.1, lerp(-0.2, 0.2, k), 0];
    p.legL = [-0.45, 0.12, 0.25];
    p.legR = [0.3, -0.1, 0.15];
    return p;
  },
  // ---------- luta desarmada (comédia: kits civil, pelado, boxe) ----------
  /** Guarda de boxe: punhos na altura do rosto, joelhos dobrados, gingando nos pés. */
  guard: (c) => guardPose(c),
  /** Jabs alternados (esquerda, direita), rápidos, com o tronco girando. */
  jab: (c) => {
    const p = guardPose(c);
    const u = frac((c.t + c.ph) / 0.7);
    const side = u < 0.5 ? -1 : 1;
    const k = Math.sin(clamp01((u % 0.5) / 0.3) * PI);
    const ext: V3 = [0.12 * side, 0.98, lerp(0.36, 0.72, k)];
    if (side < 0) p.handL = at('torso', ext, [-1, -0.5, -0.3]);
    else p.handR = at('torso', ext, [1, -0.5, -0.3]);
    p.torso[1] += -side * 0.25 * k;
    p.torso[0] += 0.08 * k;
    return p;
  },
  /** Briga desajeitada: socos largos (de "moinho"), tronco jogado para a frente. */
  brawl: (c) => {
    const p = guardPose(c);
    const u = frac((c.t + c.ph) / 0.9);
    const a = u * 2 * PI;
    p.handR = at('torso', [0.3 + Math.cos(a) * 0.15, 0.95 + Math.sin(a) * 0.25, 0.38 + Math.max(0, Math.sin(a)) * 0.22], [1, -0.3, -0.5]);
    p.handL = at('torso', [-0.3 - Math.cos(a + PI) * 0.15, 0.95 + Math.sin(a + PI) * 0.25, 0.38 + Math.max(0, Math.sin(a + PI)) * 0.22], [-1, -0.3, -0.5]);
    p.torso = [0.22, Math.sin(a) * 0.3, 0];
    p.head = [-0.1, -Math.sin(a) * 0.2, 0];
    return p;
  },
  /** Agarrando algo baixo (o bicho): agachado, braços à frente e para baixo, puxando. */
  grapple: (c) => {
    const p = base(c);
    p.weapon = { f: 'torso', p: [0, -5, 0], r: [0, 0, 0] };
    const s = Math.sin((c.t + c.ph) * 9) * 0.06;
    p.legL = [-0.75, 0.2, 1.1];
    p.legR = [-0.45, -0.2, 0.9];
    p.shift = [0, -0.3, 0];
    p.torso = [0.75, s * 2, 0];
    p.head = [-0.5, 0, 0];
    p.handR = at('torso', [0.28, 0.55 + s, 0.62], [1, -0.4, -0.2]);
    p.handL = at('torso', [-0.28, 0.55 - s, 0.62], [-1, -0.4, -0.2]);
    return p;
  },
  /** Comemoração de vitória: bíceps duplo, peito estufado, pulinhos. */
  flex: (c) => {
    const p = base(c);
    p.weapon = { f: 'torso', p: [0, -5, 0], r: [0, 0, 0] };
    const up = Math.abs(Math.sin((c.t + c.ph) * 3)) * 0.04;
    p.handR = at('torso', [0.48, 1.12, 0.05], [1, -1, 0.2]);
    p.handL = at('torso', [-0.48, 1.12, 0.05], [-1, -1, 0.2]);
    p.torso = [-0.12, 0, 0];
    p.head = [-0.2, 0, 0];
    p.shift = [0, up, 0];
    p.legL = [0, 0.15, 0.05];
    p.legR = [0, -0.15, 0.05];
    return p;
  },
  /** Tapão de cima para baixo: mão direita sobe atrás da cabeça e desce varrendo na frente (uma vez, ~0,5 s), e segue. */
  slap: (c) => {
    const p = base(c);
    p.weapon = { f: 'torso', p: [0, -5, 0], r: [0, 0, 0] };
    const k = keys(c.tau, [[0, [0]], [0.35, [0]], [0.5, [1]], [0.9, [1]]])[0];
    p.handR = at('torso', [lerp(0.42, -0.05, k), lerp(1.25, 0.45, k), lerp(-0.05, 0.5, k)], [1, -0.2, -0.6]);
    p.handL = hangL();
    p.torso = [lerp(-0.1, 0.4, k), lerp(0.35, -0.4, k), 0];
    p.head = [lerp(-0.1, 0.25, k), 0, 0];
    p.legL = [-0.3, 0.14, 0.2];
    p.legR = [0.2, -0.1, 0.15];
    return p;
  },
  /** Braço mordido: braço direito esticado à frente e baixo, sacudindo; corpo puxando para trás; mão esquerda no desespero. */
  bitten: (c) => {
    const p = base(c);
    p.weapon = { f: 'torso', p: [0, -5, 0], r: [0, 0, 0] };
    const s = Math.sin((c.t + c.ph) * 16) * 0.06;
    p.handR = at('torso', [0.2 + s, 0.55 + s, 0.55], [1, -0.6, -0.3]);
    p.handL = at('torso', [-0.35, 1.25 - s, 0.15], [-1, 0, -0.3]);
    p.torso = [-0.2, 0.3, 0];
    p.head = [-0.3, -0.2 + s, 0];
    p.legL = [-0.45, 0.16, 0.3];
    p.legR = [0.35, -0.12, 0.2];
    p.shift = [0, -0.06, 0];
    return p;
  },
  /** Chute frontal em ciclo (~0,9 s): recolhe o joelho, estica a perna direita, volta. Braços em guarda. */
  kick: (c) => {
    const p = guardPose(c);
    const u = frac((c.t + c.ph) / 0.9);
    const k = keys(u, [[0, [0, 0]], [0.25, [1, 0]], [0.45, [1, 1]], [0.65, [0, 0]], [1, [0, 0]]]);
    p.legR = [lerp(0.2, -1.3, k[0]), -0.1, lerp(0.4, 1.7, k[0]) * (1 - k[1]) + 0.1 * k[1]];
    p.torso = [lerp(0.12, -0.3, k[0]), -0.3, 0];
    return p;
  },
  /** Cansado: mãos nos joelhos, tronco caído, ofegando. */
  tired: (c) => {
    const p = base(c);
    p.weapon = { f: 'torso', p: [0, -5, 0], r: [0, 0, 0] };
    const b = Math.sin((c.t + c.ph) * 5) * 0.04;
    p.legL = [-0.35, 0.18, 0.5];
    p.legR = [-0.3, -0.18, 0.45];
    p.shift = [0, -0.12, 0];
    p.torso = [0.85 + b, 0, 0];
    p.head = [-0.6, 0, 0];
    p.handR = at('torso', [0.25, 0.15, 0.4], [1, -0.3, -0.3]);
    p.handL = at('torso', [-0.25, 0.15, 0.4], [-1, -0.3, -0.3]);
    return p;
  },
  /** Fugindo/apavorado: correndo com os braços para cima, sacudindo (combine com `move`). */
  panic: (c) => {
    const p = stride(base(c), c, RUN);
    p.weapon = { f: 'torso', p: [0, -5, 0], r: [0, 0, 0] };
    const s = Math.sin((c.t + c.ph) * 14) * 0.12;
    p.handR = at('torso', [0.42, 1.35 + s, 0.1], [1, 0, -0.3]);
    p.handL = at('torso', [-0.42, 1.35 - s, 0.1], [-1, 0, -0.3]);
    p.torso = [0.25, 0, 0];
    p.head = [-0.2, 0, 0];
    return p;
  },
  /** Susto: encolhe, vira e ergue a arma (automático quando alguém cai perto). */
  startled,
  /** Recarga: arcabuz/mosquete ~6 s com vareta; fuzil troca o carregador. */
  reload: (c) => (c.w.kind === 'arquebus' ? reloadArquebus(c) : reloadRifle(c)),
  /** Morte caindo de costas (tiro de frente). */
  deathBack: death('back'),
  /** Morte de joelhos e de bruços (tiro por trás). */
  deathKnees: death('knees'),
  /** Morte caindo de lado (tiro de lado). */
  deathSide: death('side'),
};

export const POSE_NAMES = Object.keys(POSE_LIB);
export const DEATHS = ['deathBack', 'deathKnees', 'deathSide'] as const;

/** Poses que contam como deitado (para mirar deitado quando o esquadrão atira). */
export const isLowPose = (p: string) => /prone|crawl/i.test(p);

/** Avalia uma pose pelo nome (cai em `idle` se não existir). */
export function evalPose(name: string, c: AnimCtx): Params {
  return (POSE_LIB[name] ?? POSE_LIB.idle)(c);
}

export { clamp01 };
