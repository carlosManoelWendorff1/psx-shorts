import { describe, expect, it } from 'vitest';
import { Timeline } from '../timeline';
import { Beat } from '../../episodes/schema';
import { boatPath, broadsideShots, explodeTime, fireLevel } from '../navalActions';
import { IslandShape, SEA_LEVEL } from './islandShape';

const spec = { center: [0, 0] as [number, number], radius: 75, height: 16, beach: 14, cove: { angle: 0, width: 80, depth: 30 }, plateaus: [{ x: 0, z: 12, radius: 14 }], seaDepth: 8 };
const isl = new IslandShape(spec, 7);

describe('forma da ilha', () => {
  it('linha d\'água: chão no nível do mar na costa, mar fora, terra dentro', () => {
    for (let a = 0; a < 360; a += 15) {
      const th = (a * Math.PI) / 180;
      const [x, z] = isl.shorePoint(th);
      expect(Math.abs(isl.ground(x, z) - SEA_LEVEL)).toBeLessThan(0.05);
      const [xo, zo] = isl.shorePoint(th, -10);
      expect(isl.isSea(xo, zo)).toBe(true);
      const [xi, zi] = isl.shorePoint(th, 5);
      expect(isl.isSea(xi, zi)).toBe(false);
      expect(isl.ground(xi, zi)).toBeGreaterThan(0);
    }
  });

  it('mar fundo limitado a seaDepth e interior subindo', () => {
    expect(isl.ground(0, 400)).toBeCloseTo(-spec.seaDepth, 5);
    expect(isl.depth(0, 400)).toBeCloseTo(spec.seaDepth, 5);
    expect(isl.ground(0, -20)).toBeGreaterThan(isl.ground(0, 36));
    expect(isl.depth(0, 0)).toBe(0);
  });

  it('enseada recorta a costa na direção pedida', () => {
    expect(isl.shoreRadius(0)).toBeLessThan(isl.shoreRadius(Math.PI) - 15);
  });

  it('platô plano onde fica o forte, sem mexer na praia', () => {
    const h = isl.ground(0, 12);
    for (const [dx, dz] of [[5, 0], [-6, 4], [0, -8], [8, 8]]) expect(isl.ground(dx, 12 + dz)).toBeCloseTo(h, 3);
    // A praia na frente do forte continua chegando ao mar.
    const [x, z] = isl.shorePoint(0);
    expect(isl.ground(x, z)).toBeLessThan(0.05);
  });

  it('é determinística pela semente', () => {
    const b = new IslandShape(spec, 7), c = new IslandShape(spec, 8);
    expect(b.ground(31, -17)).toBe(isl.ground(31, -17));
    expect(c.shoreRadius(1)).not.toBe(isl.shoreRadius(1));
  });
});

describe('agendas navais', () => {
  const beats = [
    { duration: 4, camera: { from: { pos: [0, 1, 0], look: [0, 0, 1] } }, actions: { g: { broadside: { target: [0, 0, 0], guns: 6 } } } },
    { duration: 5, camera: { from: { pos: [0, 1, 0], look: [0, 0, 1] } }, actions: { g: { explode: 1 }, b: { to: [10, 0] } } },
    { duration: 5, camera: { from: { pos: [0, 1, 0], look: [0, 0, 1] } }, actions: { b: { to: [10, 20] } } },
  ].map((b) => Beat.parse(b));
  const tl = new Timeline(beats);

  it('bordada: disparos em ordem, dentro do beat, bala cai depois do tiro', () => {
    const shots = broadsideShots(tl, 'g');
    expect(shots).toHaveLength(6);
    for (let i = 1; i < shots.length; i++) expect(shots[i].t).toBeGreaterThan(shots[i - 1].t);
    for (const s of shots) {
      expect(s.t).toBeLessThan(4);
      expect(s.land).toBeGreaterThan(s.t + 1);
      expect(s.gun).toBeGreaterThanOrEqual(0);
      expect(s.gun).toBeLessThan(10);
    }
  });

  it('explosão acende o fogo dali em diante', () => {
    expect(explodeTime(tl, 'g')).toBe(5);
    expect(fireLevel(tl, 'g', 4.9)).toBe(0);
    expect(fireLevel(tl, 'g', 6)).toBeGreaterThan(0.4);
  });

  it('bote: cada beat sai de onde o anterior parou', () => {
    const p = boatPath(tl, 'b', [0, 0]);
    expect(p[0]).toEqual({ from: [0, 0], to: [0, 0] });
    expect(p[1]).toEqual({ from: [0, 0], to: [10, 0] });
    expect(p[2]).toEqual({ from: [10, 0], to: [10, 20] });
  });
});
