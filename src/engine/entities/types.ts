import type * as THREE from 'three';
import type { Target } from '../../episodes/schema';
import type { Env } from '../env/Env';
import type { Terrain } from '../env/terrain';
import type { PsxMaterials } from '../psx/materials';
import type { BeatAt, Timeline } from '../timeline';

/** Tudo que uma entidade precisa saber para desenhar o instante t. */
export interface Frame {
  t: number;
  at: BeatAt;
  night: number;
  tl: Timeline;
  /** Converte uma posição/âncora do roteiro em ponto 3D. */
  resolve: (target: Target) => THREE.Vector3;
  /** Entidades somam tremor de câmera aqui (tiros, explosões...). */
  shake: number;
}

export interface BuildCtx {
  scene: THREE.Scene;
  mats: PsxMaterials;
  tl: Timeline;
  /** Altura do chão no instante do quadro atual (já desce dentro dos buracos). No construtor, vale t = 0. */
  heightAt: (x: number, z: number) => number;
  /** Buracos no terreno: `terrain.addHole({...})` (covas, crateras). Ver env/terrain.ts. */
  terrain: Terrain;
  /** Interação com o ambiente: mato, poeira, água (`env.actor`, `env.disturb`, `env.splash`). Ver env/Env.ts. */
  env: Env;
}

/**
 * Uma entidade é qualquer coisa que o roteiro comanda (exército, esquadrão, veículo...).
 * Regra de ouro: `update(f)` depende só de `f.t` — assim qualquer quadro pode ser renderizado fora de ordem.
 */
export interface Entity {
  readonly id: string;
  update(f: Frame): void;
  /** Pontos nomeados para câmera e mira, ex.: "front". '' = ponto padrão. */
  anchor?(name: string, f: Frame): THREE.Vector3 | undefined;
  /** Variáveis para o HUD, acessadas como {id.nome}. */
  vars?(f: Frame): Record<string, number | string>;
}
