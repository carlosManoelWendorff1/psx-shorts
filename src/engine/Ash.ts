import * as THREE from 'three';
import { box } from './models';
import type { PsxMaterials } from './psx/materials';
import { hash1 } from './rng';

const N = 500;
const BOX = 36;

/** Flocos de cinza caindo em volta da câmera, determinísticos em t. `amount` 0..1 controla quantos aparecem. */
export class Ash {
  private readonly mesh: THREE.InstancedMesh;
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3(1, 1, 1);

  constructor(scene: THREE.Scene, mats: PsxMaterials) {
    this.mesh = new THREE.InstancedMesh(box(0.12, 0.02, 0.12), mats.basic({ color: '#a8a39a' }), N);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(t: number, cam: THREE.Vector3, amount: number): void {
    const n = Math.floor(N * Math.max(0, Math.min(1, amount)));
    this.mesh.count = n;
    if (!n) return;
    const wrap = (x: number) => ((x % BOX) + BOX) % BOX - BOX / 2;
    for (let i = 0; i < n; i++) {
      const fall = 0.6 + hash1(i * 3) * 0.6;
      const x = wrap(hash1(i) * BOX + Math.sin(t * 0.7 + i) * 0.8 + t * 0.4 - cam.x) + cam.x;
      const z = wrap(hash1(i + 7) * BOX + Math.cos(t * 0.5 + i) * 0.8 - cam.z) + cam.z;
      const y = wrap(hash1(i + 13) * BOX - t * fall - cam.y) + cam.y;
      this.e.set(t * hash1(i + 2) * 3, t * hash1(i + 5) * 2, 0);
      this.m4.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e), this.s);
      this.mesh.setMatrixAt(i, this.m4);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
