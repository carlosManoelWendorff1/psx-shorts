import * as THREE from 'three';
import { hash1 } from '../rng';

/**
 * Balas de tiro mirado (agenda de combate): cada risco é um segmento explícito que sai do CANO
 * e anda ao longo do cano até o ponto de impacto. Feito de caixas finas (aparece mesmo em baixa resolução).
 */
export class Streaks {
  private readonly mesh: THREE.InstancedMesh;
  private slot = 0;
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private static readonly Z = new THREE.Vector3(0, 0, 1);

  constructor(scene: THREE.Scene, color: THREE.ColorRepresentation, private readonly width = 0.035, max = 16) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color, fog: false }), max);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.begin();
    this.end();
  }

  begin(): void {
    this.slot = 0;
  }

  /** Um risco de `a` até `b`. */
  add(a: THREE.Vector3, b: THREE.Vector3): void {
    if (this.slot >= this.mesh.count) return;
    this.d.subVectors(b, a);
    const len = this.d.length();
    if (len < 1e-3) return;
    this.c.addVectors(a, b).multiplyScalar(0.5);
    this.q.setFromUnitVectors(Streaks.Z, this.d.divideScalar(len));
    this.m4.compose(this.c, this.q, this.s.set(this.width, this.width, len));
    this.mesh.setMatrixAt(this.slot++, this.m4);
  }

  end(): void {
    this.m4.makeScale(0, 0, 0);
    for (let i = this.slot; i < this.mesh.count; i++) this.mesh.setMatrixAt(i, this.m4);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Riscos de bala traçante, determinísticos em t. Reutilizado por esquadrões e veículos. */
export class Tracers {
  private readonly lines: THREE.LineSegments;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();

  constructor(scene: THREE.Scene, private readonly max: number, color = '#ffd98a') {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(max * 6), 3));
    this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, fog: false }));
    this.lines.frustumCulled = false;
    scene.add(this.lines);
  }

  update(t: number, origins: THREE.Vector3[], target: THREE.Vector3 | null, spread: number, speed = 3): void {
    const attr = this.lines.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const active = target && origins.length ? Math.ceil(this.max * 0.65) : 0;
    for (let j = 0; j < this.max; j++) {
      if (j >= active) {
        arr.fill(-999, j * 6, j * 6 + 6);
        continue;
      }
      const from = origins[j % origins.length];
      const cycle = t * speed + j * 0.173;
      const seed = Math.floor(cycle) * 31 + j;
      const p = cycle - Math.floor(cycle);
      this.b.set(target!.x + (hash1(seed) - 0.5) * spread * 2, target!.y + (hash1(seed + 1) - 0.5), target!.z + (hash1(seed + 2) - 0.5) * 6);
      this.a.lerpVectors(from, this.b, p);
      arr.set([this.a.x, this.a.y, this.a.z], j * 6);
      this.a.lerpVectors(from, this.b, Math.min(1, p + 0.07));
      arr.set([this.a.x, this.a.y, this.a.z], j * 6 + 3);
    }
    attr.needsUpdate = true;
  }
}
