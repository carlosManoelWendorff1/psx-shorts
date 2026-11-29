/**
 * Diagnósticos que rodam na página (modo `?render=1`) para o `npm run qa`.
 * Só leem a cena: nada aqui muda o que o vídeo mostra.
 */
import * as THREE from 'three';
import type { Engine } from '../engine/Engine';
import type { Target } from '../episodes/schema';
import type { Frame } from '../engine/entities/types';
import { CENTER, lumaStats, type FrameStats } from './frameStats';

export interface CameraReport {
  /** Distância (m) até a malha mais próxima da câmera, em qualquer direção (null = nada até `near`). */
  nearest: number | null;
  nearestWhat: string | null;
  /** Câmera parece estar dentro de uma malha (a superfície está entre ela e o alvo, colada nela). */
  inside: boolean;
  /** Algo tapa a linha câmera → alvo. */
  occluded: boolean;
  occluder: string | null;
  /** Distância (m) da câmera até o que tapa o alvo. */
  occluderDist: number | null;
  /** Maior fração do centro do quadro ocupada por um único objeto (0..1). */
  fill: { fraction: number; what: string };
  /** Distância câmera → alvo (m). */
  targetDist: number;
  pos: [number, number, number];
  look: [number, number, number];
}

const DIRS = (() => {
  const d: THREE.Vector3[] = [];
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) d.push(new THREE.Vector3(x, y, z).normalize());
  return d; // 26 direções
})();

/** Descreve uma malha para o relatório (as malhas do motor não têm nome). */
function describe(o: THREE.Object3D): string {
  const names: string[] = [];
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.name) names.push(p.name);
  const mesh = o as THREE.Mesh;
  const geo = mesh.geometry?.type?.replace('Geometry', '') ?? '?';
  const kind = (o as THREE.InstancedMesh).isInstancedMesh ? 'InstancedMesh' : o.type;
  return `${names.length ? names.join('<') + ' ' : ''}${kind}(${geo})`;
}

/** Malhas enormes (chão, rio, morro) não contam como "objeto ocupando o quadro". */
function isHuge(o: THREE.Object3D): boolean {
  const g = (o as THREE.Mesh).geometry;
  if (!g) return false;
  g.boundingSphere ?? g.computeBoundingSphere();
  return (g.boundingSphere?.radius ?? 0) > 15;
}

function visibleMeshes(scene: THREE.Scene): THREE.Mesh[] {
  const list: THREE.Mesh[] = [];
  scene.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return; // ignora pontos (cinza, faíscas) e linhas (traçantes)
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (mats.every((x) => !x.visible || (x.transparent && x.opacity < 0.35))) return;
    // Instâncias se movem a cada quadro: força recalcular a esfera envolvente antes do raio.
    if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).boundingSphere = null;
    list.push(m);
  });
  return list;
}

/**
 * Raios a partir da câmera no instante t (o quadro precisa ter sido desenhado com `renderAt(t)`):
 * 26 raios curtos (proximidade) + câmera → alvo e alvo → câmera (oclusão / câmera dentro de malha).
 */
export function cameraReport(engine: Engine, near = 0.3): CameraReport {
  const { scene, camera, look } = engine.inspect();
  scene.updateMatrixWorld();
  const meshes = visibleMeshes(scene);
  const ray = new THREE.Raycaster();
  const pos = camera.position.clone();

  let nearest: number | null = null;
  let nearestWhat: string | null = null;
  ray.far = near;
  for (const d of DIRS) {
    ray.set(pos, d);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit && (nearest === null || hit.distance < nearest)) {
      nearest = hit.distance;
      nearestWhat = describe(hit.object);
    }
  }

  const toTarget = look.clone().sub(pos);
  const dist = toTarget.length();
  // Folga perto do alvo: a âncora fica dentro do próprio modelo (cabeça, arma, corpo).
  const margin = Math.max(0.8, dist * 0.12);
  let occluded = false;
  let occluder: string | null = null;
  let occluderDist: number | null = null;
  let inside = false;
  if (dist > margin + 0.05) {
    const dir = toTarget.clone().normalize();
    ray.far = dist - margin;
    ray.set(pos, dir);
    const fwd = ray.intersectObjects(meshes, false)[0];
    if (fwd) {
      occluded = true;
      occluder = `${describe(fwd.object)} a ${fwd.distance.toFixed(2)} m da câmera`;
      occluderDist = fwd.distance;
    }
    // Do alvo para a câmera: pega superfícies viradas para fora (câmera dentro de um tronco, por exemplo).
    ray.set(look, dir.clone().negate());
    ray.near = margin;
    ray.far = dist;
    const back = ray.intersectObjects(meshes, false)[0];
    ray.near = 0;
    if (back) {
      const fromCam = dist - back.distance;
      if (fromCam < near && !fwd) inside = true;
      if (!occluded) {
        occluded = true;
        occluder = `${describe(back.object)} a ${fromCam.toFixed(2)} m da câmera`;
        occluderDist = fromCam;
      }
    }
  }
  // Quanto do centro do quadro um único objeto ocupa (grade 7×7 de raios pela tela).
  const counts = new Map<string, { n: number; what: string }>();
  const ndc = new THREE.Vector2();
  ray.near = 0;
  ray.far = Infinity;
  const N = 7;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      ndc.set(-0.6 + (1.2 * i) / (N - 1), -0.5 + (1.0 * j) / (N - 1));
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(meshes, false)[0];
      if (!hit || isHuge(hit.object)) continue; // chão, rio, morros: ocupar o quadro é normal
      // Instâncias: as partes de um mesmo soldado (corpo, cabeça, arma) dividem o instanceId dentro do grupo.
      const inst = (hit.object as THREE.InstancedMesh).isInstancedMesh;
      const key = inst ? `${hit.object.parent?.uuid}:${hit.instanceId}` : hit.object.uuid;
      const c = counts.get(key) ?? { n: 0, what: describe(hit.object) };
      c.n++;
      counts.set(key, c);
    }
  }
  let fill = { fraction: 0, what: '' };
  for (const c of counts.values()) if (c.n / (N * N) > fill.fraction) fill = { fraction: c.n / (N * N), what: c.what };

  const r = (v: THREE.Vector3): [number, number, number] => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
  return {
    nearest, nearestWhat, inside, occluded, occluder, occluderDist,
    fill: { fraction: +fill.fraction.toFixed(2), what: fill.what },
    targetDist: +dist.toFixed(2), pos: r(pos), look: r(look),
  };
}

let statCanvas: HTMLCanvasElement | null = null;

/** Luminância do quadro 3D (sem HUD/máscaras), reduzido para 108×192. Centro e quadro inteiro. */
export function sceneStats(engine: Engine): { center: FrameStats; full: FrameStats } {
  const src = engine.inspect().canvas;
  const w = 108;
  const h = Math.round((w * src.height) / src.width);
  statCanvas ??= document.createElement('canvas');
  statCanvas.width = w;
  statCanvas.height = h;
  const g = statCanvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, 0, 0, w, h);
  const data = g.getImageData(0, 0, w, h).data;
  return { center: lumaStats(data, w, h, CENTER), full: lumaStats(data, w, h) };
}

/** Tenta resolver cada âncora no instante t. Devolve as que falharam com a mensagem. */
export function checkAnchors(engine: Engine, t: number, targets: Target[]): { target: string; error: string }[] {
  const tl = engine.tl;
  const f = { t, at: tl.at(t), tl, night: 0, shake: 0 } as Frame;
  f.resolve = (x: Target) => engine.resolve(x, f);
  const bad: { target: string; error: string }[] = [];
  for (const target of targets) {
    try {
      engine.resolve(target, f);
    } catch (e) {
      bad.push({ target: String(target), error: (e as Error).message });
    }
  }
  return bad;
}

export interface SheetCell {
  /** Imagens (data URL) do beat: início, meio, fim. */
  images: string[];
  title: string;
  caption: string;
  issues: string[];
  severity: 'ok' | 'warning' | 'error';
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('imagem inválida'));
    im.src = src;
  });

function wrapText(g: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (g.measureText(next).width > maxW && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines) break;
    } else cur = next;
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  else if (lines.length === maxLines && cur) lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,2}$/, '…');
  return lines;
}

const COLORS = { ok: '#3a3a3a', warning: '#e0a020', error: '#e03030' };

/**
 * Monta um mosaico em PNG: cada célula = as imagens de um beat lado a lado,
 * com índice/tempo/título, legenda e problemas embaixo. `cols` células por linha.
 */
export async function contactSheet(cells: SheetCell[], opts: { tileW: number; cols: number }): Promise<string> {
  const { tileW, cols } = opts;
  const per = Math.max(1, ...cells.map((c) => c.images.length));
  const first = await loadImage(cells[0].images[0]);
  const tileH = Math.round((tileW * first.height) / first.width);
  const pad = 10;
  const textH = 150;
  const cellW = per * tileW + (per - 1) * 4 + pad * 2;
  const cellH = tileH + textH + pad * 2;
  const rows = Math.ceil(cells.length / cols);
  const cv = document.createElement('canvas');
  cv.width = cols * cellW;
  cv.height = rows * cellH;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#111';
  g.fillRect(0, 0, cv.width, cv.height);
  for (const [n, c] of cells.entries()) {
    const x = (n % cols) * cellW;
    const y = Math.floor(n / cols) * cellH;
    g.strokeStyle = COLORS[c.severity];
    g.lineWidth = c.severity === 'ok' ? 2 : 6;
    g.strokeRect(x + 3, y + 3, cellW - 6, cellH - 6);
    for (const [i, src] of c.images.entries()) {
      const im = await loadImage(src);
      g.drawImage(im, x + pad + i * (tileW + 4), y + pad, tileW, tileH);
    }
    let ty = y + pad + tileH + 26;
    g.fillStyle = '#fff';
    g.font = 'bold 22px sans-serif';
    g.fillText(c.title, x + pad, ty, cellW - pad * 2);
    g.font = '17px sans-serif';
    g.fillStyle = '#ccc';
    for (const line of wrapText(g, c.caption || '(sem legenda)', cellW - pad * 2, 2)) {
      ty += 21;
      g.fillText(line, x + pad, ty);
    }
    g.font = 'bold 16px sans-serif';
    g.fillStyle = COLORS[c.severity] === COLORS.ok ? '#8c8' : COLORS[c.severity];
    for (const line of c.issues.length ? c.issues.slice(0, 4) : ['ok']) {
      ty += 20;
      if (ty > y + cellH - pad) break;
      g.fillText(line, x + pad, ty, cellW - pad * 2);
    }
  }
  return cv.toDataURL('image/png');
}
