import * as THREE from 'three';
import type { PsxMaterials } from '../psx/materials';
import { tex } from '../psx/textures';
import { hash1 } from '../rng';
import { MAX_HOLES, type GroundFx } from './shaders';
import { holeProfile, holeSize, RIM_OUT, type Hole, type HoleKind, type Terrain } from './terrain';

const SEGS: Record<HoleKind, number> = { pit: 10, crater: 12 };
const STEPS: Record<HoleKind, number[]> = {
  pit: [0, 0.4, 0.7, 0.78, 0.84, 0.9, 0.95, 1, 1.06, 1.12, 1.18, 1.25],
  crater: [0, 0.2, 0.4, 0.6, 0.75, 0.88, 1, 1.1, 1.2, 1.3, 1.4],
};
const CLUMPS = 7;

/**
 * Desenha os buracos do `Terrain`: uma "tigela" de terra (paredes + fundo, mais escura no fundo),
 * a borda de terra solta, o monte de terra ao lado e os torrões voando enquanto cavam.
 * O chão é recortado na boca do buraco pelo shader (`patchGround`), então a cova é vista de qualquer ângulo.
 */
export class HoleMeshes {
  private readonly geos: Record<HoleKind, THREE.BufferGeometry>;
  private readonly mat: THREE.Material;
  private readonly moundMat: THREE.Material;
  private readonly moundGeo = new THREE.IcosahedronGeometry(1, 1);
  private readonly meshes = new Map<number, { bowl: THREE.Mesh; mound?: THREE.Mesh }>();
  private readonly clumps: THREE.InstancedMesh;
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, mats: PsxMaterials, private readonly terrain: Terrain, private readonly fx: GroundFx) {
    const dirt = tex.ground('dirt', 5);
    dirt.repeat.set(3, 2);
    const m = mats.lambert({ map: dirt, side: THREE.DoubleSide });
    m.vertexColors = true;
    this.mat = m;
    this.geos = { pit: bowlGeometry('pit'), crater: bowlGeometry('crater') };
    const md = tex.ground('dirt', 6);
    md.repeat.set(2, 1);
    this.moundMat = mats.lambert({ map: md });
    this.clumps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.lambert({ color: '#4a3826' }), 64 * CLUMPS);
    this.clumps.frustumCulled = false;
    scene.add(this.clumps);
  }

  private meshFor(h: Hole) {
    let it = this.meshes.get(h.id);
    if (!it) {
      // Cada buraco tem a própria malha: os vértices seguem o chão (encosta), não um plano reto.
      const bowl = new THREE.Mesh(this.geos[h.kind].clone(), this.mat);
      bowl.frustumCulled = false;
      this.scene.add(bowl);
      let mound: THREE.Mesh | undefined;
      if (h.mound) {
        mound = new THREE.Mesh(this.moundGeo, this.moundMat);
        mound.rotation.y = hash1(h.id * 5.3) * 3;
        this.scene.add(mound);
      }
      it = { bowl, mound };
      this.meshes.set(h.id, it);
    }
    return it;
  }

  /** Escreve a tigela no mundo: cada vértice desce `profundidade` a partir do chão original naquele ponto. */
  private conform(bowl: THREE.Mesh, h: Hole, radius: number, depth: number): void {
    const src = this.geos[h.kind].attributes.position as THREE.BufferAttribute;
    const dst = bowl.geometry.attributes.position as THREE.BufferAttribute;
    const a = spinOf(h.id), c = Math.cos(a), sn = Math.sin(a);
    for (let i = 0; i < src.count; i++) {
      const lx = src.getX(i) * radius, lz = src.getZ(i) * radius;
      const x = h.x + lx * c + lz * sn, z = h.z - lx * sn + lz * c;
      dst.setXYZ(i, x, this.terrain.baseAt(x, z) + src.getY(i) * depth, z);
    }
    dst.needsUpdate = true;
    bowl.geometry.computeVertexNormals();
  }

  /** Atualiza malhas e os uniforms do recorte do chão. `cam` escolhe os buracos mais próximos se houver muitos. */
  update(t: number, cam: THREE.Vector3): void {
    const open: { h: Hole; r: number; d2: number }[] = [];
    let clump = 0;
    for (const h of this.terrain.holes) {
      const p = this.terrain.progressOf(h, t);
      const it = this.meshFor(h);
      const sz = holeSize(h, p);
      const vis = p > 0.001 && sz.radius > 0.01;
      it.bowl.visible = vis;
      if (it.mound) it.mound.visible = vis;
      if (!vis) continue;
      this.conform(it.bowl, h, sz.radius, Math.max(0.02, sz.depth));
      open.push({ h, r: sz.radius, d2: (h.x - cam.x) ** 2 + (h.z - cam.z) ** 2 });
      if (it.mound && h.mound) {
        const k = Math.sqrt(p) * (h.mound.size ?? 1);
        it.mound.position.set(h.x + h.mound.dx, h.base - 0.05, h.z + h.mound.dz);
        it.mound.scale.set(0.7 * k, 0.38 * k, 0.55 * k);
      }
      // Torrões voando da cova para o monte enquanto cavam.
      if (h.digFx && this.terrain.digging(h, t) && clump + CLUMPS <= this.clumps.count) {
        const tx = h.mound ? h.mound.dx : Math.cos(h.id) * 1.4, tz = h.mound ? h.mound.dz : Math.sin(h.id) * 1.4;
        for (let k = 0; k < CLUMPS; k++) {
          const ph = (t * 1.5 + k / CLUMPS + hash1(h.id * 11 + k) * 0.3) % 1;
          const sd = h.id * 97 + k * 13 + Math.floor(t * 1.5 + k / CLUMPS);
          const jx = (hash1(sd) - 0.5) * 0.5, jz = (hash1(sd + 1) - 0.5) * 0.5;
          const y0 = h.base - sz.depth * 0.6, y1 = h.base + 0.15;
          const x = h.x + (tx + jx) * ph, z = h.z + (tz + jz) * ph;
          const y = y0 + (y1 - y0) * ph + 4 * 1.1 * ph * (1 - ph);
          const sc = 0.08 + hash1(sd + 2) * 0.1;
          this.e.set(ph * 7, ph * 5 + k, 0);
          this.m4.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e), this.s.set(sc, sc * 0.8, sc));
          this.clumps.setMatrixAt(clump++, this.m4);
        }
      }
    }
    this.m4.makeScale(0, 0, 0);
    for (let i = clump; i < this.clumps.count; i++) this.clumps.setMatrixAt(i, this.m4);
    this.clumps.instanceMatrix.needsUpdate = true;

    // Recorte do chão: os buracos mais perto da câmera (o shader tem um limite).
    open.sort((a, b) => a.d2 - b.d2);
    const n = Math.min(MAX_HOLES, open.length);
    for (let i = 0; i < n; i++) {
      const { h, r } = open[i];
      const inner = r * Math.cos(Math.PI / SEGS[h.kind]) * 0.985;
      this.fx.uHoles.value[i].set(h.x, h.z, inner, r * RIM_OUT[h.kind] * 0.85);
    }
    this.fx.uHoleN.value = n;
  }
}

/** Ângulo fixo por buraco (quebra a simetria entre crateras). */
const spinOf = (id: number) => hash1(id * 3.1) * Math.PI;

/** Tigela normalizada (raio 1, profundidade 1) com o perfil do buraco; mais escura no fundo. */
function bowlGeometry(kind: HoleKind): THREE.BufferGeometry {
  const pts = STEPS[kind].map((u) => new THREE.Vector2(Math.max(0.0001, u), -holeProfile(kind, u) - (u >= RIM_OUT[kind] ? 0.03 : 0)));
  const g = new THREE.LatheGeometry(pts, SEGS[kind]);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // Sombra de oclusão: a boca já começa mais escura que o chão (o olho lê "buraco") e o fundo é quase preto.
    // Na cratera, o centro fica chamuscado (cinza-escuro).
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    const k = y < -0.001 ? 0.66 * (1 - 0.62 * Math.pow(Math.min(1, -y), 0.8)) : 1.08;
    const burn = kind === 'crater' ? Math.max(0, 1 - r / 0.8) * 0.5 : 0;
    // Quebra a simetria (torrões, raízes): um pouco de ruído por vértice.
    const n = 0.9 + 0.2 * hash1(i * 1.7);
    col[i * 3] = k * n * (1 - burn);
    col[i * 3 + 1] = k * n * 0.95 * (1 - burn * 0.9);
    col[i * 3 + 2] = k * n * 0.9 * (1 - burn * 0.75);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
