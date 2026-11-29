import type { z } from 'zod';
import type { CamKey, Target } from '../../episodes/schema';
import type { Shot } from './framing';

/**
 * Macros de câmera para os episódios: devolvem chaves (`CamKey`) prontas, sem número mágico.
 *
 *   camera: { from: closeup('selva.m3', { side: 40 }), to: wide('selva') }
 *   camera: shot(pov('selva.m0', 'guardas.u1', { kind: 'binoculars' }))
 *   camera: crane('selva', { to: 30 })
 *
 * Personagens ("selva.m3", "guardas.u1", "sentinela.hero") são enquadrados pela altura deles:
 * o plano nunca corta a cabeça, venha o personagem em pé, agachado ou deitado.
 */

/** Uma chave de câmera como se escreve no roteiro. */
export type CamKeyInput = z.input<typeof CamKey>;

interface FrameOpts {
  /** Graus a partir da frente do rosto (0 = de frente, 90 = perfil, 180 = de costas). */
  side?: number;
  /** Ângulo fixo no mundo (como `orbit.yaw`), em vez de seguir o rosto. */
  yaw?: number;
  /** Graus acima do olhar (positivo = de cima). */
  tilt?: number;
  fov?: number;
  dist?: number;
  exposure?: number;
}

/**
 * Close de um personagem (ou de um objeto/âncora, ex.: "sentinela.hero.weapon", "nau2.sail").
 * `shot`: 'face' (rosto), 'head' (cabeça e ombros, padrão), 'bust' (meio peito), 'waist' (cintura), 'full' (corpo inteiro).
 */
export function closeup(subject: string, o: FrameOpts & { shot?: Exclude<Shot, 'group'>; size?: number } = {}): CamKeyInput {
  return {
    look: subject,
    fov: o.fov ?? 32,
    exposure: o.exposure,
    frame: { shot: o.shot ?? 'head', side: o.side ?? 25, yaw: o.yaw, tilt: o.tilt ?? 4, dist: o.dist, size: o.size },
  };
}

/** Plano médio (da cintura para cima). */
export const medium = (subject: string, o: FrameOpts = {}): CamKeyInput => closeup(subject, { fov: 36, ...o, shot: 'waist' });

/** Corpo inteiro. */
export const full = (subject: string, o: FrameOpts = {}): CamKeyInput => closeup(subject, { fov: 40, tilt: 8, ...o, shot: 'full' });

/** Detalhe de um objeto ou parte (arma, vela, proa, animal): `size` = metros que devem caber no quadro. */
export const detail = (anchor: string, size = 1.2, o: FrameOpts = {}): CamKeyInput => closeup(anchor, { fov: 32, tilt: 10, ...o, shot: 'object', size });

/** O grupo inteiro (esquadrão), de perto o bastante para ver as ações. */
export function group(subject: string, o: Omit<FrameOpts, 'side'> & { size?: number } = {}): CamKeyInput {
  return { look: subject, fov: o.fov ?? 42, exposure: o.exposure, frame: { shot: 'group', yaw: o.yaw ?? 200, tilt: o.tilt ?? 22, dist: o.dist, size: o.size } };
}

/**
 * Plano aberto de um lugar (estabelecer onde estamos). `place` = ponto ou âncora;
 * `dist`/`height`/`yaw` como no `orbit`.
 */
export function wide(place: Target, o: { dist?: number; yaw?: number; height?: number; fov?: number; exposure?: number } = {}): CamKeyInput {
  return { look: place, fov: o.fov ?? 50, exposure: o.exposure, orbit: { dist: o.dist ?? 28, yaw: o.yaw ?? 200, height: o.height ?? 12 } };
}

/** Acompanha um assunto em movimento, um pouco atrás e acima (`yaw` no mundo, como `orbit`). */
export function follow(subject: string, o: { dist?: number; yaw?: number; height?: number; fov?: number; exposure?: number } = {}): CamKeyInput {
  return { look: subject, fov: o.fov ?? 44, exposure: o.exposure, orbit: { dist: o.dist ?? 8, yaw: o.yaw ?? 200, height: o.height ?? 3 } };
}

/** Por cima do ombro de `a`, olhando para `b`. `side` > 0 = ombro direito. */
export function overShoulder(a: string, b: Target, o: { dist?: number; side?: number; height?: number; fov?: number; exposure?: number } = {}): CamKeyInput {
  const from = /\.(m|u)\d+$|\.hero$/.test(a) ? `${a}.head` : a;
  return { look: b, fov: o.fov ?? 38, exposure: o.exposure, over: { from, dist: o.dist ?? 1.6, side: o.side ?? 0.6, height: o.height ?? 0.35 } };
}

/** Lentes de primeira pessoa: fov padrão e quanto do alvo deve caber na altura do quadro. */
export const LENSES = {
  /** Olho nu. */
  eyes: { fov: 55, fit: undefined as number | undefined },
  /** Binóculo (~7x): o alvo aparece inteiro, com um pouco de entorno. */
  binoculars: { fov: 18, fit: 5 },
  /** Luneta: cabeça e tronco do alvo enchem o retículo. */
  scope: { fov: 10, fit: 4.2 }, // o círculo ocupa ~metade da altura do quadro
};

/**
 * Primeira pessoa: câmera nos olhos de `owner` (ex.: "selva.m0"), olhando para `target`.
 * Ignora o corpo do dono e o mato logo à frente; com `fit`, o fov se ajusta à distância para o alvo
 * ocupar `fit` metros na altura do quadro. `zoom` força um fov fixo (graus).
 */
export function pov(owner: string, target: Target, o: { kind?: keyof typeof LENSES; zoom?: number; fit?: number; lift?: number; exposure?: number } = {}): CamKeyInput {
  const lens = LENSES[o.kind ?? 'eyes'];
  const fit = o.zoom !== undefined ? undefined : o.fit ?? lens.fit;
  return {
    pos: `${owner}.eyes`,
    look: target,
    fov: o.zoom ?? lens.fov,
    exposure: o.exposure,
    pov: { fit, lift: o.lift ?? 0.15, clear: 1.2 },
  };
}

/** Monta `beat.camera` a partir de uma ou duas chaves. */
export function shot(from: CamKeyInput, to?: CamKeyInput, o: { ease?: 'linear' | 'in' | 'out' | 'inOut'; shake?: number; avoid?: boolean } = {}) {
  return { from, to, ease: o.ease, shake: o.shake, avoid: o.avoid };
}

/**
 * Grua final: começa perto do assunto e sobe, mas SEMPRE olhando para ele e com o fov fechando
 * para ele continuar legível lá de cima (nada de terminar num quadro vazio).
 */
export function crane(subject: string, o: { yaw?: number; startDist?: number; endDist?: number; endHeight?: number; fov?: number; endFov?: number; shake?: number } = {}) {
  const yaw = o.yaw ?? 200;
  const endDist = o.endDist ?? 14;
  const endHeight = o.endHeight ?? 12;
  return shot(
    { look: subject, fov: o.fov ?? 45, orbit: { dist: o.startDist ?? 7, yaw, height: 2 } },
    { look: subject, fov: o.endFov ?? 34, orbit: { dist: endDist, yaw: yaw + 25, height: endHeight } },
    { shake: o.shake ?? 0.03 },
  );
}
