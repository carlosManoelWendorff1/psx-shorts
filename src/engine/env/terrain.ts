/**
 * Buracos no terreno (puro, sem Three.js — testável).
 *
 * Um só sistema para tudo que abre o chão: covas de armadilha, buraco da fogueira dakota e crateras.
 * Cada buraco tem um `progress(t)` 0..1 (cavando aos poucos, ou a explosão abrindo), sempre função de `t`,
 * então qualquer quadro pode ser desenhado fora de ordem.
 *
 * `heightAt(x, z)` desce dentro dos buracos: quem fica em cima de uma cova afunda nela,
 * e a borda de terra solta / o anel da cratera sobem um pouco.
 */

export type HoleKind = 'pit' | 'crater';

export interface HoleSpec {
  x: number;
  z: number;
  /** Raio da boca (m), já cavado por completo. */
  radius: number;
  /** Profundidade (m), já cavado por completo. */
  depth: number;
  /** pit = paredes quase retas e fundo plano (cova); crater = bacia com borda levantada. */
  kind?: HoleKind;
  /** Quanto do buraco existe no instante t, 0..1. Padrão: sempre pronto. */
  progress?: (t: number) => number;
  /** Coberto e firme (ex.: armadilha tapada): `heightAt` ignora o buraco enquanto for true. */
  capped?: (t: number) => boolean;
  /** Monte de terra tirada do buraco, ao lado (deslocamento [dx, dz] e tamanho). Cresce com o progresso. */
  mound?: { dx: number; dz: number; size?: number };
  /** Terra voando para fora enquanto o progresso aumenta (cavando). Padrão: true para `pit`. */
  digFx?: boolean;
}

export interface Hole extends Required<Omit<HoleSpec, 'mound' | 'capped'>> {
  readonly id: number;
  mound?: HoleSpec['mound'];
  capped?: HoleSpec['capped'];
  /** Altura do chão original no centro (preenchida por quem registra). */
  base: number;
  /** false enquanto a posição ainda não foi decidida (ex.: cratera de um tiro que ainda não caiu). */
  placed: boolean;
}

/** Borda de terra solta (pit) ou anel da cratera: vai de 1 a RIM_OUT vezes o raio. */
export const RIM_OUT = { pit: 1.25, crater: 1.4 } as const;
const RIM_H = { pit: 0.08, crater: 0.2 } as const;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (k: number) => k * k * (3 - 2 * k);

/** Raio e profundidade do buraco num certo progresso (cavando: abre a boca primeiro, depois aprofunda). */
export function holeSize(h: Pick<Hole, 'radius' | 'depth' | 'kind'>, p: number): { radius: number; depth: number } {
  if (p <= 0) return { radius: 0, depth: 0 };
  if (h.kind === 'crater') return { radius: h.radius * (0.7 + 0.3 * p), depth: h.depth * p };
  return { radius: h.radius * Math.min(1, 0.55 + p * 1.5), depth: h.depth * p };
}

/**
 * Perfil normalizado: u = distância / raio, devolve quanto desce (1 = fundo, 0 = nível do chão,
 * negativo = borda acima do chão, em unidades de profundidade).
 */
export function holeProfile(kind: HoleKind, u: number): number {
  if (kind === 'crater') {
    if (u < 1) return 1 - u * u;
    if (u < RIM_OUT.crater) return -RIM_H.crater * Math.sin((Math.PI * (u - 1)) / (RIM_OUT.crater - 1));
    return 0;
  }
  // Cova: fundo plano até 78% do raio, parede íngreme até a boca, borda de terra solta.
  if (u < 0.78) return 1;
  if (u < 1) return smooth(1 - (u - 0.78) / 0.22);
  if (u < RIM_OUT.pit) return -RIM_H.pit * Math.sin((Math.PI * (u - 1)) / (RIM_OUT.pit - 1)) / 1;
  return 0;
}

export class Terrain {
  readonly holes: Hole[] = [];
  /** Instante do quadro atual (o mundo atualiza antes das entidades). */
  t = 0;
  private nextId = 0;

  constructor(private readonly base: (x: number, z: number) => number = () => 0) {}

  /** Registra um buraco. Devolve o objeto (x/z podem ser mudados depois, com `placed`). */
  addHole(spec: HoleSpec, placed = true): Hole {
    const h: Hole = {
      id: this.nextId++,
      x: spec.x,
      z: spec.z,
      radius: spec.radius,
      depth: spec.depth,
      kind: spec.kind ?? 'pit',
      progress: spec.progress ?? (() => 1),
      capped: spec.capped,
      mound: spec.mound,
      digFx: spec.digFx ?? (spec.kind ?? 'pit') === 'pit',
      base: placed ? this.base(spec.x, spec.z) : 0,
      placed,
    };
    this.holes.push(h);
    return h;
  }

  /** Decide a posição de um buraco registrado sem lugar (ex.: cratera). */
  place(h: Hole, x: number, z: number): void {
    h.x = x;
    h.z = z;
    h.base = this.base(x, z);
    h.placed = true;
  }

  progressOf(h: Hole, t = this.t): number {
    return h.placed ? clamp01(h.progress(t)) : 0;
  }

  /** Quanto o chão desce em (x, z) por causa dos buracos (positivo = mais fundo). */
  depthAt(x: number, z: number, t = this.t): number {
    let down = 0;
    for (const h of this.holes) {
      if (!h.placed) continue;
      const dx = x - h.x, dz = z - h.z;
      const reach = h.radius * RIM_OUT[h.kind];
      if (dx * dx + dz * dz > reach * reach) continue;
      if (h.capped?.(t)) continue;
      const p = this.progressOf(h, t);
      if (p <= 0) continue;
      const s = holeSize(h, p);
      if (s.radius <= 0) continue;
      const d = holeProfile(h.kind, Math.sqrt(dx * dx + dz * dz) / s.radius) * s.depth;
      // Buracos sobrepostos: vale o mais fundo; bordas só somam onde não há buraco.
      if (d > 0) down = Math.max(down, d);
      else if (down <= 0) down = Math.min(down, d);
    }
    return down;
  }

  /** Chão original, sem buracos. */
  baseAt(x: number, z: number): number {
    return this.base(x, z);
  }

  /** Altura do chão com os buracos. */
  heightAt(x: number, z: number, t = this.t): number {
    return this.base(x, z) - this.depthAt(x, z, t);
  }

  /** Buracos "cavando agora" (o progresso subiu nos últimos `win` segundos). */
  digging(h: Hole, t = this.t, win = 0.25): boolean {
    return this.progressOf(h, t) - this.progressOf(h, t - win) > 0.002;
  }
}
