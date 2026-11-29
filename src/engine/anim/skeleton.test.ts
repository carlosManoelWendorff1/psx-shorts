import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ARQUEBUS, DEATHS, POSE_NAMES, RIFLE, evalPose, strideFor, type AnimCtx } from './poses';
import { B, blend, fk, newFrames, newSolved, solve } from './skeleton';

const ctx = (w = RIFLE, o: Partial<AnimCtx> = {}): AnimCtx => ({ t: 1.3, ph: 0.4, dist: 0, moving: false, tau: 1.5, w, H: 1.4, ...o });
const pos = (m: THREE.Matrix4) => new THREE.Vector3().setFromMatrixPosition(m);

describe('esqueleto', () => {
  for (const w of [RIFLE, ARQUEBUS])
    for (const name of POSE_NAMES)
      it(`${w.kind}/${name}: as mãos alcançam o alvo`, () => {
        // Vários instantes (ciclos e clipes).
        for (const tau of [0, 0.4, 1.2, 2.6, 3.4, 4.6, 5.8]) {
          const s = solve(evalPose(name, ctx(w, { tau, t: tau, dist: tau * 1.3, moving: true })), newSolved());
          expect(s.reachR, `${name} mão direita τ=${tau}`).toBeLessThan(0.06);
          expect(s.reachL, `${name} mão esquerda τ=${tau}`).toBeLessThan(0.06);
        }
      });

  it('em pé: os pés ficam no chão', () => {
    for (const name of ['idle', 'walk', 'run', 'crouch', 'aim', 'sit', 'dig'])
      for (const d of [0, 0.3, 0.7, 1.1]) {
        const fr = fk(evalPose(name, ctx(RIFLE, { dist: d, moving: true })), newFrames());
        const low = Math.min(...[fr.shinL, fr.shinR].flatMap((m) => [new THREE.Vector3(0, -0.42, -0.1), new THREE.Vector3(0, -0.42, 0.22)].map((v) => v.applyMatrix4(m).y)));
        expect(low, name).toBeGreaterThan(-0.02);
        expect(low, name).toBeLessThan(0.2);
      }
  });

  it('andando: o pé de apoio não patina', () => {
    // Segue o pé esquerdo durante a fase de apoio (primeira metade do ciclo), com o corpo avançando `dist`.
    const stride = strideFor(0.36);
    const zs: number[] = [];
    for (let i = 0; i <= 10; i++) {
      const dist = (i / 10) * (stride / 2) * 0.9;
      const fr = fk(evalPose('walk', ctx(RIFLE, { dist, moving: true, ph: 0 })), newFrames());
      zs.push(new THREE.Vector3(0, -0.42, 0.06).applyMatrix4(fr.shinL).z + dist);
    }
    expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(0.08);
  });

  it('mistura entre poses com referenciais diferentes não explode', () => {
    for (const [a, b] of [['aim', 'binoculars'], ['prone', 'run'], ['dig', 'proneAim'], ['idle', 'deathBack']]) {
      const s = solve(blend(evalPose(a, ctx()), evalPose(b, ctx()), 0.5), newSolved());
      for (const m of s.bones) for (const v of m.elements) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('mortes terminam deitadas', () => {
    for (const d of DEATHS) {
      const s = solve(evalPose(d, ctx(ARQUEBUS, { tau: 3 })), newSolved());
      expect(pos(s.bones[B.head]).y, d).toBeLessThan(0.7);
    }
  });
});
