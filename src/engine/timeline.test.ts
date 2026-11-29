import { describe, expect, it } from 'vitest';
import { Beat } from '../episodes/schema';
import { Timeline } from './timeline';

const cam = { from: { pos: [0, 0, 0], look: [0, 0, -1] } };
const tl = new Timeline([
  Beat.parse({ duration: 2, camera: cam, stats: { ammo: [100, 50] }, env: { night: 0 } }),
  Beat.parse({ duration: 3, camera: cam, env: { night: [0, 1] } }),
  Beat.parse({ duration: 1, camera: cam, stats: { ammo: 0 } }),
]);

describe('Timeline', () => {
  it('soma as durações', () => expect(tl.duration).toBe(6));

  it('acha o beat certo', () => {
    expect(tl.at(0).beat.index).toBe(0);
    expect(tl.at(2.5).beat.index).toBe(1);
    expect(tl.at(99).beat.index).toBe(2);
  });

  it('interpola e herda stats', () => {
    expect(tl.stat('ammo', 1)).toBeCloseTo(75);
    expect(tl.stat('ammo', 3)).toBe(50); // herdado do fim do beat 0
    expect(tl.stat('ammo', 5.5)).toBe(0);
    expect(tl.stat('fuel', 1)).toBeUndefined();
  });

  it('herda o ambiente', () => {
    expect(tl.env('night', 5.5, 0)).toBe(1);
    expect(tl.env('fog', 1, 0.3)).toBe(0.3);
  });
});
