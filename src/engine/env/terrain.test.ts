import { describe, expect, it } from 'vitest';
import { holeProfile, Terrain } from './terrain';

describe('Terrain (buracos)', () => {
  it('sem buracos, heightAt é o chão original', () => {
    const tr = new Terrain((x) => x * 0.1);
    expect(tr.heightAt(5, 3)).toBeCloseTo(0.5);
  });

  it('cova pronta: fundo plano na profundidade, chão normal longe', () => {
    const tr = new Terrain();
    tr.addHole({ x: 2, z: 2, radius: 1, depth: 1.2 });
    expect(tr.heightAt(2, 2)).toBeCloseTo(-1.2);
    expect(tr.heightAt(2.5, 2)).toBeCloseTo(-1.2);
    expect(tr.heightAt(6, 2)).toBe(0);
    // Borda de terra solta: um pouco acima do chão.
    expect(tr.heightAt(3.12, 2)).toBeGreaterThan(0);
  });

  it('cavando aos poucos, determinístico em t', () => {
    const tr = new Terrain();
    tr.addHole({ x: 0, z: 0, radius: 1, depth: 1, progress: (t) => t / 4 });
    expect(tr.heightAt(0, 0, 0)).toBe(0);
    expect(tr.heightAt(0, 0, 2)).toBeCloseTo(-0.5);
    expect(tr.heightAt(0, 0, 4)).toBeCloseTo(-1);
    expect(tr.heightAt(0, 0, 9)).toBeCloseTo(-1); // não passa de 1
    tr.t = 2;
    expect(tr.heightAt(0, 0)).toBeCloseTo(-0.5); // usa o instante do quadro
    expect(tr.digging(tr.holes[0], 2)).toBe(true);
    expect(tr.digging(tr.holes[0], 6)).toBe(false);
  });

  it('cratera: bacia + anel levantado, só depois de posicionada', () => {
    const tr = new Terrain();
    const h = tr.addHole({ x: 0, z: 0, radius: 2, depth: 0.8, kind: 'crater', progress: (t) => (t >= 1 ? 1 : 0) }, false);
    expect(tr.heightAt(10, 10, 5)).toBe(0);
    tr.place(h, 10, 10);
    expect(tr.heightAt(10, 10, 0.5)).toBe(0);
    expect(tr.heightAt(10, 10, 5)).toBeCloseTo(-0.8);
    expect(tr.heightAt(11, 10, 5)).toBeCloseTo(-0.8 * (1 - 0.25));
    expect(tr.heightAt(12.4, 10, 5)).toBeGreaterThan(0);
  });

  it('armadilha coberta é firme; ao ceder, volta a ser buraco', () => {
    const tr = new Terrain();
    tr.addHole({ x: 0, z: 0, radius: 0.8, depth: 1.3, capped: (t) => t < 3 });
    expect(tr.heightAt(0, 0, 1)).toBe(0);
    expect(tr.heightAt(0, 0, 4)).toBeCloseTo(-1.3);
  });

  it('buracos sobrepostos: vale o mais fundo', () => {
    const tr = new Terrain();
    tr.addHole({ x: 0, z: 0, radius: 1, depth: 0.5 });
    tr.addHole({ x: 0.2, z: 0, radius: 1, depth: 1.5 });
    expect(tr.heightAt(0.1, 0)).toBeCloseTo(-1.5);
  });

  it('perfil contínuo na boca', () => {
    for (const k of ['pit', 'crater'] as const) {
      expect(Math.abs(holeProfile(k, 0.999))).toBeLessThan(0.02);
      expect(Math.abs(holeProfile(k, 1.001))).toBeLessThan(0.02);
    }
  });
});
