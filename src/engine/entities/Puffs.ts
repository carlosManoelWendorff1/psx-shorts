import * as THREE from 'three';
import { box } from '../models';
import type { PsxMaterials } from '../psx/materials';
import { hash1 } from '../rng';

/** Tipo de nuvenzinha: sangue (névoa escura na direção da bala), poeira (no chão), fumaça (arcabuz), clarão. */
export type PuffKind = 'blood' | 'dust' | 'smoke' | 'flash';

interface Spec {
  life: number;
  n: number;
  size: number;
  /** Velocidade ao longo de `dir` (m/s) e espalhamento lateral. */
  speed: number;
  spread: number;
  rise: number;
  /** Cresce (fumaça) ou só encolhe. */
  grow: number;
}

const SPECS: Record<PuffKind, Spec> = {
  blood: { life: 0.45, n: 5, size: 0.09, speed: 1.6, spread: 0.5, rise: -0.4, grow: 0 },
  dust: { life: 0.9, n: 6, size: 0.16, speed: 0.4, spread: 0.7, rise: 0.5, grow: 0.8 },
  smoke: { life: 3.2, n: 9, size: 0.32, speed: 1.2, spread: 0.45, rise: 0.35, grow: 2.6 },
  flash: { life: 0.09, n: 3, size: 0.32, speed: 2.5, spread: 0.12, rise: 0, grow: 0.6 },
};

/**
 * Partículas cúbicas (estilo PSX), determinísticas em t: quem chama lista, a cada quadro, os "puffs" vivos
 * (`emit(t, t0, pos, dir, seed)`) e o helper escreve as instâncias. Sem estado entre quadros.
 */
export class Puffs {
  private readonly mesh: THREE.InstancedMesh;
  private slot = 0;
  private readonly m4 = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly e = new THREE.Euler();
  private readonly spec: Spec;

  constructor(scene: THREE.Scene, mats: PsxMaterials, readonly kind: PuffKind, color: THREE.ColorRepresentation, max = 64) {
    this.spec = SPECS[kind];
    this.mesh = new THREE.InstancedMesh(box(1, 1, 1), mats.basic({ color, fog: kind !== 'flash' }), max);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.begin();
    this.end();
  }

  /** Duração de um puff deste tipo (s). */
  get life(): number {
    return this.spec.life;
  }

  begin(): void {
    this.slot = 0;
  }

  /** Desenha um puff nascido em t0 em `pos`, soprado na direção `dir` (unitário). `scale` multiplica o tamanho. */
  emit(t: number, t0: number, pos: THREE.Vector3, dir: THREE.Vector3, seed: number, scale = 1): void {
    const sp = this.spec;
    const age = t - t0;
    if (age < 0 || age > sp.life) return;
    const p = age / sp.life;
    const out = 1 - (1 - p) * (1 - p); // sai rápido e desacelera
    for (let k = 0; k < sp.n && this.slot < this.mesh.count; k++, this.slot++) {
      const h = (j: number) => hash1(seed * 7.13 + k * 3.7 + j) - 0.5;
      const sp2 = sp.speed * (0.6 + (h(1) + 0.5) * 0.8) * sp.life;
      this.v.set(
        pos.x + (dir.x * sp2 + h(2) * sp.spread) * out,
        pos.y + (dir.y * sp2 + h(3) * sp.spread * 0.6) * out + sp.rise * age,
        pos.z + (dir.z * sp2 + h(4) * sp.spread) * out,
      );
      const size = sp.size * scale * (0.6 + (h(5) + 0.5) * 0.8) * (1 + sp.grow * p) * (sp.grow > 1 ? 1 - p * p : 1 - p);
      this.e.set(h(6) * 3, h(7) * 3, h(8) * 3);
      this.m4.compose(this.v, this.q.setFromEuler(this.e), this.s.setScalar(Math.max(0, size)));
      this.mesh.setMatrixAt(this.slot, this.m4);
    }
  }

  /** Esconde as instâncias que sobraram neste quadro. */
  end(): void {
    this.m4.makeScale(0, 0, 0);
    for (let i = this.slot; i < this.mesh.count; i++) this.mesh.setMatrixAt(i, this.m4);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
