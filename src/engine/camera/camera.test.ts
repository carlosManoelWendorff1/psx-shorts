import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Beat, CamKey } from '../../episodes/schema';
import { fitDistance, fovFor, HEAD_TOP, personFrame, sideDir } from './framing';
import { closeup, crane, group, overShoulder, pov, wide } from './macros';
import { applyCorrection, CANDIDATES, chooseCorrections, correctionAt, NO_CORRECTION, Occluders } from './obstruction';

const ASPECT = 1080 / 1920;

describe('enquadramento', () => {
  it('distância cabe o assunto na vertical e na horizontal', () => {
    const d = fitDistance(1, 0.2, 30, ASPECT);
    const visible = 2 * d * Math.tan((15 * Math.PI) / 180);
    expect(visible).toBeGreaterThanOrEqual(1);
    // Largo demais para o quadro vertical: a largura manda.
    const dw = fitDistance(0.2, 1, 30, ASPECT);
    expect(2 * dw * Math.tan((15 * Math.PI) / 180) * ASPECT).toBeGreaterThanOrEqual(1);
  });

  it('fovFor é o inverso da distância', () => {
    const fov = fovFor(2, 10);
    expect(fitDistance(2, 0, fov, ASPECT) / 1.15).toBeCloseTo(10, 5);
  });

  it('close de cabeça nunca corta o topo da cabeça (A4)', () => {
    const head = new THREE.Vector3(0, 1.9, 0);
    const p = { head, body: new THREE.Vector3(0, 1.2, 0), ground: 0 };
    for (const shot of ['head', 'bust', 'waist', 'full'] as const) {
      const f = personFrame(p, shot);
      const fov = 32;
      const d = fitDistance(f.span, f.width, fov, ASPECT);
      const halfVisible = d * Math.tan((fov * Math.PI) / 360);
      expect(f.center.y + halfVisible).toBeGreaterThan(head.y + HEAD_TOP);
    }
  });

  it('lado relativo ao rosto', () => {
    const fwd = new THREE.Vector3(1, 0, 0);
    expect(sideDir(fwd, 0).x).toBeCloseTo(1);
    expect(Math.abs(sideDir(fwd, 90).z)).toBeCloseTo(1);
  });
});

describe('desvio de obstáculos', () => {
  it('correção gira, aproxima e sobe em volta do alvo', () => {
    const look = new THREE.Vector3(0, 1, 0);
    const p = applyCorrection(new THREE.Vector3(0, 1, 10), look, { yaw: 90, scale: 0.5, lift: 2 });
    expect(p.x).toBeCloseTo(5);
    expect(p.z).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(3);
  });

  it('prefere uma correção única para o plano inteiro', () => {
    const blocked = CANDIDATES[1];
    const list = chooseCorrections(4, (i, c) => c !== NO_CORRECTION || i === 0);
    expect(new Set(list).size).toBe(1);
    expect(list[0]).toBe(blocked);
  });

  it('sem correção comum, cada amostra pega a sua e a transição é suave', () => {
    const a = CANDIDATES[3], b = CANDIDATES[4];
    const list = chooseCorrections(2, (i, c) => (i === 0 ? c === a : c === b));
    expect(list).toEqual([a, b]);
    const mid = correctionAt(list, 0.5);
    expect(mid.yaw).toBeCloseTo((a.yaw + b.yaw) / 2);
  });

  it('determinístico: mesma entrada, mesma escolha', () => {
    const f = (i: number, c: typeof NO_CORRECTION) => (i * 7 + CANDIDATES.indexOf(c)) % 5 === 0;
    expect(chooseCorrections(9, f)).toEqual(chooseCorrections(9, f));
  });

  it('raio acha malhas comuns e instanciadas, e ignora as escondidas', () => {
    const scene = new THREE.Scene();
    const mat = new THREE.MeshLambertMaterial();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 1), mat);
    wall.position.set(0, 1.5, 5);
    scene.add(wall);
    const trees = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 4, 0.5), mat, 2);
    trees.setMatrixAt(0, new THREE.Matrix4().makeTranslation(10, 2, 5));
    trees.setMatrixAt(1, new THREE.Matrix4().makeScale(0, 0, 0));
    scene.add(trees);
    const occ = new Occluders(scene, () => 0);
    occ.collect();
    const look = new THREE.Vector3(0, 1.5, 0);
    expect(occ.firstHit(look, new THREE.Vector3(0, 1.5, 10))).toBeCloseTo(4.5);
    expect(occ.firstHit(new THREE.Vector3(10, 1, 0), new THREE.Vector3(10, 1, 10))).toBeCloseTo(4.75);
    expect(occ.isClear(new THREE.Vector3(-6, 1.5, 0), look, 0.3)).toBe(true);
    expect(occ.isClear(new THREE.Vector3(0, 1.5, 10), look, 0.3)).toBe(false);
    // Câmera abaixo do chão nunca vale.
    expect(occ.isClear(new THREE.Vector3(-6, 0.1, 0), look, 0.3)).toBe(false);
    wall.visible = false;
    occ.collect();
    expect(occ.firstHit(look, new THREE.Vector3(0, 1.5, 10))).toBeNull();
  });
});

describe('macros', () => {
  it('geram chaves válidas para o roteiro', () => {
    for (const k of [closeup('selva.m3', { side: 40 }), pov('selva.m0', 'guardas.u1', { kind: 'scope' }), wide([0, 0, 0]), group('selva'), overShoulder('selva.m0', 'acampamento')]) {
      expect(CamKey.safeParse(k).success).toBe(true);
    }
    expect(Beat.safeParse({ duration: 2, camera: crane('selva') }).success).toBe(true);
  });

  it('pov usa os olhos do dono e a lente certa', () => {
    const k = pov('selva.m0', 'guardas.u1', { kind: 'binoculars' });
    expect(k.pos).toBe('selva.m0.eyes');
    expect(k.pov?.fit).toBeGreaterThan(0);
    expect(pov('a.m0', 'b', { zoom: 12 }).fov).toBe(12);
  });

  it('grua termina olhando o assunto', () => {
    const c = crane('selva');
    expect(c.to?.look).toBe('selva');
    expect(c.to?.orbit?.height).toBeGreaterThan(c.from.orbit!.height!);
  });
});
