/**
 * Forma da ilha (puro, sem Three.js — testável).
 *
 * A linha da praia é um círculo deformado (senos com fase sorteada pela semente) com uma enseada recortada.
 * `inland(x, z)` = metros para dentro da ilha a partir da linha d'água (negativo = mar).
 * O perfil do chão sai só disso:
 *   mar fundo (até `seaDepth`) → talude → água rasa (9%) → praia (areia) → interior subindo até `height`,
 * com platôs planos onde o roteiro pede (forte).
 * O nível do mar é y = 0 (`SEA_LEVEL`).
 */

export interface IslandSpec {
  center: [number, number];
  radius: number;
  height: number;
  beach: number;
  cove?: { angle: number; width: number; depth: number };
  plateaus: { x: number; z: number; radius: number; height?: number }[];
  seaDepth: number;
}

export const SEA_LEVEL = 0;
/** Inclinação da água rasa e da praia (m por m). */
export const BEACH_SLOPE = 0.09;
/** Até onde (m mar adentro) vai a água rasa antes do talude. */
export const SHELF = 8;
/** Abaixo disto (m abaixo do nível do mar) o chão está "na água". */
export const WET_DEPTH = 0.12;

const DEG = Math.PI / 180;
const smooth = (a: number, b: number, v: number) => {
  const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** Diferença de ângulos em (-π, π]. */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Fases da costa a partir da semente (determinístico). */
function phases(seed: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 6; i++) {
    const x = Math.sin((seed + 1) * 127.1 + i * 311.7) * 43758.5453;
    out.push((x - Math.floor(x)) * Math.PI * 2);
  }
  return out;
}

export class IslandShape {
  private readonly ph: number[];
  private readonly plateauH: number[];

  constructor(readonly spec: IslandSpec, seed = 1) {
    this.ph = phases(seed);
    this.plateauH = spec.plateaus.map((p) => p.height ?? this.raw(p.x, p.z));
  }

  /** Raio da linha d'água na direção `theta` (radianos, 0 = +z, como `orbit.yaw`). */
  shoreRadius(theta: number): number {
    const s = this.spec, p = this.ph;
    let r = s.radius * (1 + 0.07 * Math.sin(3 * theta + p[0]) + 0.045 * Math.sin(5 * theta + p[1]) + 0.025 * Math.sin(9 * theta + p[2]));
    if (s.cove) {
      const half = (s.cove.width * DEG) / 2;
      const d = wrap(theta - s.cove.angle * DEG);
      if (Math.abs(d) < half) {
        // Enseada arredondada; as pontas (cabos) ficam um pouco salientes.
        const u = d / half;
        r -= s.cove.depth * Math.cos((u * Math.PI) / 2) ** 2;
      } else if (Math.abs(d) < half * 1.35) {
        const u = (Math.abs(d) - half) / (half * 0.35);
        r += s.cove.depth * 0.18 * Math.sin(u * Math.PI);
      }
    }
    return r;
  }

  /** Metros para dentro da ilha a partir da linha d'água (negativo = no mar). */
  inland(x: number, z: number): number {
    const dx = x - this.spec.center[0], dz = z - this.spec.center[1];
    return this.shoreRadius(Math.atan2(dx, dz)) - Math.hypot(dx, dz);
  }

  /** Ponto da linha d'água na direção `theta` (para a espuma e para os roteiros). */
  shorePoint(theta: number, offset = 0): [number, number] {
    const r = this.shoreRadius(theta) - offset;
    return [this.spec.center[0] + Math.sin(theta) * r, this.spec.center[1] + Math.cos(theta) * r];
  }

  /** Altura do chão sem os platôs. */
  private raw(x: number, z: number): number {
    const s = this.spec;
    const u = this.inland(x, z);
    if (u < -SHELF) return Math.max(-s.seaDepth, -SHELF * BEACH_SLOPE - (-u - SHELF) * 0.25);
    const top = s.beach * BEACH_SLOPE;
    if (u <= s.beach) {
      // Dunas baixinhas na areia seca.
      const dune = u > s.beach * 0.45 ? 0.12 * Math.sin(x * 0.21 + this.ph[3]) * Math.sin(z * 0.17 + this.ph[4]) * smooth(s.beach * 0.45, s.beach, u) : 0;
      return u * BEACH_SLOPE + dune;
    }
    // Interior: sobe suave, com morros.
    const hills = 0.78 + 0.22 * Math.sin(x * 0.045 + this.ph[5]) * Math.cos(z * 0.05 + this.ph[0]);
    const ramp = smooth(0, s.radius * 0.5, u - s.beach);
    return top + (s.height - top) * ramp * hills + (u - s.beach) * 0.02 * (1 - ramp);
  }

  /** Altura do chão em (x, z). */
  ground(x: number, z: number): number {
    let y = this.raw(x, z);
    if (!this.spec.plateaus.length) return y;
    // Platôs não mexem na praia nem no mar: viram uma ribanceira no alto da praia.
    const u = this.inland(x, z), b = this.spec.beach;
    const keep = smooth(b - 2, b + 10, u);
    this.spec.plateaus.forEach((p, i) => {
      const d = Math.hypot(x - p.x, z - p.z);
      const w = (1 - smooth(p.radius, p.radius + 14, d)) * keep;
      if (w > 0) y += (this.plateauH[i] - y) * w;
    });
    return y;
  }

  /** O chão está debaixo d'água (mar). */
  isSea(x: number, z: number): boolean {
    return this.ground(x, z) < SEA_LEVEL - WET_DEPTH;
  }

  /** Profundidade da água em (x, z) (0 em terra). */
  depth(x: number, z: number): number {
    return Math.max(0, SEA_LEVEL - this.ground(x, z));
  }
}
