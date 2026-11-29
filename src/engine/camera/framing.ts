import * as THREE from 'three';

/**
 * Matemática de enquadramento (pura, sem cena): quanto do personagem cabe no quadro,
 * a que distância a câmera fica para isso e para onde ela olha.
 */

export type Shot = 'face' | 'head' | 'bust' | 'waist' | 'full' | 'group' | 'object';

/** Altura (m) que cada plano mostra num personagem em pé, largura mínima e quanto o centro desce da cabeça para o peito. */
export const SHOTS: Record<Exclude<Shot, 'group' | 'object'>, { span: number; width: number; toBody: number }> = {
  face: { span: 0.75, width: 0.75, toBody: 0 },
  head: { span: 1.0, width: 0.95, toBody: 0.12 },
  bust: { span: 1.5, width: 1.25, toBody: 0.32 },
  waist: { span: 1.8, width: 1.4, toBody: 0.55 },
  full: { span: 0, width: 1.6, toBody: 0.8 }, // span = altura do personagem + folga
};

/** Topo da cabeça acima do centro do rosto (cabeças caricatas + capacete/chapéu). */
export const HEAD_TOP = 0.7;
/** Folga do quadro: o assunto ocupa ~1/MARGIN da altura útil. */
export const MARGIN = 1.15;

const DEG = Math.PI / 180;

/**
 * Distância para caber `span` m na vertical e `width` m na horizontal,
 * com fov vertical `fovDeg` e proporção `aspect` (largura/altura; vertical 9:16 = 0.5625).
 */
export function fitDistance(span: number, width: number, fovDeg: number, aspect: number): number {
  const tv = Math.tan((fovDeg * DEG) / 2);
  const dV = span / 2 / tv;
  const dH = width / 2 / (tv * aspect);
  return Math.max(dV, dH) * MARGIN;
}

/** Fov vertical (graus) para `size` m ocuparem a altura do quadro a `dist` m. */
export function fovFor(size: number, dist: number): number {
  return (2 * Math.atan(size / 2 / Math.max(0.01, dist))) / DEG;
}

export interface PersonPoints {
  /** Centro do rosto. */
  head: THREE.Vector3;
  /** Peito/corpo (âncora padrão do soldado). */
  body: THREE.Vector3;
  /** Altura do chão sob o personagem. */
  ground: number;
}

/** Ponto para onde olhar e altura/largura do que deve caber, para um plano de personagem. */
export function personFrame(p: PersonPoints, shot: Exclude<Shot, 'group' | 'object'>): { center: THREE.Vector3; span: number; width: number } {
  const s = SHOTS[shot];
  const top = p.head.y + HEAD_TOP;
  const height = top - p.ground;
  // Deitado ou agachado: a cabeça está baixa; o corpo se estende no chão.
  const lying = height < 1.1;
  if (shot === 'full') {
    const center = p.head.clone().lerp(p.body, 0.5);
    if (!lying) center.y = (top + p.ground) / 2;
    const reach = p.head.distanceTo(p.body) * 2.2;
    return { center, span: Math.max(height, reach) + 0.4, width: Math.max(s.width, reach) };
  }
  const center = p.head.clone().lerp(p.body, s.toBody);
  // Rosto e cabeça: centro no rosto (um pouco acima). Planos maiores: o topo da cabeça manda.
  if (shot === 'face' || shot === 'head') center.y = Math.max(center.y, p.head.y - 0.05);
  else if (!lying) center.y = top - s.span / 2 + 0.04 * s.span; // um pouco de ar acima da cabeça
  return { center, span: s.span, width: s.width };
}

/** Direção horizontal (unitária) a partir de `forward` girada `sideDeg` graus em torno de Y. */
export function sideDir(forward: THREE.Vector3, sideDeg: number, out = new THREE.Vector3()): THREE.Vector3 {
  out.set(forward.x, 0, forward.z);
  if (out.lengthSq() < 1e-8) out.set(0, 0, 1);
  out.normalize();
  return out.applyAxisAngle(new THREE.Vector3(0, 1, 0), sideDeg * DEG);
}

/** Direção do yaw no mundo, no mesmo padrão de `orbit` (0 = lado +z). */
export function yawDir(yawDeg: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(Math.sin(yawDeg * DEG), 0, Math.cos(yawDeg * DEG));
}

/** Posição da câmera: a `dist` m do centro, na direção horizontal `dir`, elevada `tiltDeg` graus. */
export function placeAt(center: THREE.Vector3, dir: THREE.Vector3, dist: number, tiltDeg: number, out = new THREE.Vector3()): THREE.Vector3 {
  const c = Math.cos(tiltDeg * DEG), s = Math.sin(tiltDeg * DEG);
  return out.set(center.x + dir.x * dist * c, center.y + dist * s, center.z + dir.z * dist * c);
}
