import * as THREE from 'three';

/**
 * Desvio de obstáculos da câmera: um raio do alvo até a câmera contra a cena (árvores, mato,
 * personagens, paliçada, barracas — malhas instanciadas incluídas). Se algo tapa, testamos
 * correções em ordem de "custo" (aproximar, contornar, subir) e ficamos com a primeira livre.
 */

/** Ajuste aplicado ao vetor alvo→câmera: gira `yaw` graus em Y, multiplica a distância por `scale`, sobe `lift` m. */
export interface Correction {
  yaw: number;
  scale: number;
  lift: number;
}

export const NO_CORRECTION: Correction = { yaw: 0, scale: 1, lift: 0 };

/** Correções candidatas, da mais discreta para a mais forte. A ordem é fixa: mesmo quadro → mesma escolha. */
export const CANDIDATES: Correction[] = (() => {
  const list: Correction[] = [NO_CORRECTION];
  const add = (yaw: number, scale: number, lift: number) => list.push({ yaw, scale, lift });
  for (const s of [0.82, 0.66]) add(0, s, 0);
  for (const y of [12, 24]) { add(y, 1, 0); add(-y, 1, 0); }
  add(0, 1, 0.6);
  for (const y of [12, 24]) { add(y, 0.8, 0.3); add(-y, 0.8, 0.3); }
  add(0, 0.52, 0);
  for (const y of [40, 60]) { add(y, 1, 0); add(-y, 1, 0); }
  add(0, 1, 1.4);
  for (const y of [40, 60]) { add(y, 0.75, 0.6); add(-y, 0.75, 0.6); }
  for (const y of [90, 130]) { add(y, 0.85, 0.4); add(-y, 0.85, 0.4); }
  add(0, 0.4, 0.3);
  add(0, 1, 3);
  for (const y of [30, -30, 90, -90]) add(y, 0.7, 2.5);
  add(0, 0.6, 5);
  return list;
})();

const Y = new THREE.Vector3(0, 1, 0);

/** Aplica a correção: devolve a nova posição da câmera. */
export function applyCorrection(pos: THREE.Vector3, look: THREE.Vector3, c: Correction, out = new THREE.Vector3()): THREE.Vector3 {
  out.subVectors(pos, look).applyAxisAngle(Y, (c.yaw * Math.PI) / 180).multiplyScalar(c.scale).add(look);
  out.y += c.lift;
  return out;
}

/** Mistura duas correções (para passar suavemente de uma amostra à outra). */
export function mixCorrection(a: Correction, b: Correction, k: number): Correction {
  return { yaw: a.yaw + (b.yaw - a.yaw) * k, scale: a.scale + (b.scale - a.scale) * k, lift: a.lift + (b.lift - a.lift) * k };
}

/**
 * Escolhe as correções de um plano a partir de amostras ao longo do beat.
 * `clear(i, c)` diz se a amostra i fica livre com a correção c.
 * Preferimos UMA correção que sirva para o plano inteiro (sem saltos); se não houver,
 * cada amostra pega a sua (e o motor interpola entre elas).
 */
export function chooseCorrections(samples: number, clear: (i: number, c: Correction) => boolean, candidates = CANDIDATES): Correction[] {
  const whole = wholeShot(samples, clear, candidates);
  if (whole) return whole;
  const out: Correction[] = [];
  for (let i = 0; i < samples; i++) out.push(candidates.find((c) => clear(i, c)) ?? NO_CORRECTION);
  return out;
}

/** A primeira correção que serve para todas as amostras (repetida), ou null. */
export function wholeShot(samples: number, clear: (i: number, c: Correction) => boolean, candidates = CANDIDATES): Correction[] | null {
  for (const c of candidates) {
    let ok = true;
    for (let i = 0; i < samples && ok; i++) ok = clear(i, c);
    if (ok) return new Array(samples).fill(c);
  }
  return null;
}

/** Correção no progresso k (0..1) do beat, interpolando as amostras com suavização. */
export function correctionAt(list: Correction[], k: number): Correction {
  if (list.length === 1) return list[0];
  const x = Math.min(1, Math.max(0, k)) * (list.length - 1);
  const i = Math.min(list.length - 2, Math.floor(x));
  const f = x - i;
  return mixCorrection(list[i], list[i + 1], f * f * (3 - 2 * f));
}

const PROBES = [
  new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
  new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0),
];

/** Esfera envolvente de cada instância no mundo (x, y, z, raio), recalculada quando as matrizes mudam. */
interface InstCache {
  version: number;
  spheres: Float32Array;
}

/** Malhas que bloqueiam a câmera e os testes de raio contra elas. */
export class Occluders {
  private readonly ray = new THREE.Raycaster();
  private readonly hits: THREE.Intersection[] = [];
  private readonly dir = new THREE.Vector3();
  private readonly cache = new WeakMap<THREE.InstancedMesh, InstCache>();
  private readonly tmpMesh = new THREE.Mesh();
  private readonly m4 = new THREE.Matrix4();
  private readonly sph = new THREE.Sphere();
  private readonly probe = new THREE.Vector3();
  private list: THREE.Mesh[] = [];

  constructor(private readonly scene: THREE.Scene, private readonly heightAt: (x: number, z: number) => number) {}

  /** Recolhe as malhas visíveis agora (a visibilidade e as posições mudam de quadro para quadro). */
  collect(): void {
    this.scene.updateMatrixWorld(true);
    const list: THREE.Mesh[] = [];
    this.scene.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && blocks(m)) list.push(m);
    });
    this.list = list;
  }

  /**
   * Distância (a partir de `from`) do primeiro obstáculo até `to`, pulando `skipStart` m no começo e `skipEnd` no fim.
   * Malhas instanciadas: antes do teste exato, um filtro barato por esfera de cada instância.
   */
  firstHit(from: THREE.Vector3, to: THREE.Vector3, skipStart = 0, skipEnd = 0): number | null {
    const h = this.cast(from, to, skipStart, skipEnd, true);
    return h.length ? h[0] : null;
  }

  /** Todas as distâncias de obstáculos entre `from` e `to` (ordenadas). */
  allHits(from: THREE.Vector3, to: THREE.Vector3, skipStart = 0, skipEnd = 0): number[] {
    return this.cast(from, to, skipStart, skipEnd, false);
  }

  /** A câmera em `cam` vê `look` sem nada no caminho, não está colada em um modelo e fica acima do chão. */
  isClear(cam: THREE.Vector3, look: THREE.Vector3, skipStart: number, room = 0.35): boolean {
    if (cam.y < this.heightAt(cam.x, cam.z) + 0.25) return false;
    if (this.firstHit(look, cam, skipStart) !== null) return false;
    for (const d of PROBES) if (this.firstHit(cam, this.probe.copy(cam).addScaledVector(d, room)) !== null) return false;
    return true;
  }

  private cast(from: THREE.Vector3, to: THREE.Vector3, skipStart: number, skipEnd: number, firstOnly: boolean): number[] {
    const len = from.distanceTo(to);
    if (len - skipEnd <= skipStart) return [];
    const d = this.dir.subVectors(to, from).divideScalar(len);
    this.ray.set(from, d);
    this.ray.near = skipStart;
    this.ray.far = len - skipEnd;
    const out: number[] = [];
    const hits = this.hits;
    for (const m of this.list) {
      hits.length = 0;
      const im = m as THREE.InstancedMesh;
      if (!im.isInstancedMesh) {
        m.raycast(this.ray, hits);
      } else {
        const s = this.spheres(im);
        const mesh = this.tmpMesh;
        mesh.geometry = im.geometry;
        mesh.material = im.material;
        for (let i = 0, n = im.count; i < n; i++) {
          const r = s[i * 4 + 3];
          if (r <= 0) continue;
          // Ponto do raio mais perto do centro da esfera.
          const cx = s[i * 4] - from.x, cy = s[i * 4 + 1] - from.y, cz = s[i * 4 + 2] - from.z;
          let t = cx * d.x + cy * d.y + cz * d.z;
          if (t < skipStart - r || t > len - skipEnd + r) continue;
          t = Math.min(len - skipEnd, Math.max(skipStart, t));
          const ex = cx - d.x * t, ey = cy - d.y * t, ez = cz - d.z * t;
          if (ex * ex + ey * ey + ez * ez > r * r) continue;
          im.getMatrixAt(i, this.m4);
          mesh.matrixWorld.multiplyMatrices(im.matrixWorld, this.m4);
          mesh.raycast(this.ray, hits);
        }
      }
      for (const h of hits) out.push(h.distance);
      if (firstOnly && out.length) break;
    }
    return out.sort((a, b) => a - b);
  }

  private spheres(im: THREE.InstancedMesh): Float32Array {
    const v = im.instanceMatrix.version;
    let c = this.cache.get(im);
    if (c && c.version === v && c.spheres.length >= im.count * 4) return c.spheres;
    if (!im.geometry.boundingSphere) im.geometry.computeBoundingSphere();
    const base = im.geometry.boundingSphere!;
    const arr = c && c.spheres.length >= im.count * 4 ? c.spheres : new Float32Array(im.count * 4);
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, this.m4);
      this.m4.premultiply(im.matrixWorld);
      this.sph.copy(base).applyMatrix4(this.m4);
      arr[i * 4] = this.sph.center.x;
      arr[i * 4 + 1] = this.sph.center.y;
      arr[i * 4 + 2] = this.sph.center.z;
      arr[i * 4 + 3] = this.sph.radius < 1e-4 ? 0 : this.sph.radius; // escala 0 = instância escondida
    }
    c = { version: v, spheres: arr };
    this.cache.set(im, c);
    return arr;
  }
}

/** Só malhas "sólidas": sem efeitos (material básico: chamas, clarões, olhos, cinza) e sem planos achatados (chão, rio, mapa). */
function blocks(m: THREE.Mesh): boolean {
  // Chão da ilha, mar, espuma: superfícies enormes que não tapam a lente (como o chão plano).
  if (m.userData.noOcclude) return false;
  const mat = m.material as THREE.Material & { isMeshBasicMaterial?: boolean };
  if (Array.isArray(mat) || mat.isMeshBasicMaterial || (mat.transparent && mat.opacity < 0.6)) return false;
  const g = m.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox!;
  return b.max.y - b.min.y > 0.05;
}
