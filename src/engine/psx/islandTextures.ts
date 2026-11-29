import * as THREE from 'three';
import type { Rng } from '../rng';
import { canvasTexture } from './textures';

/** Texturas procedurais da ilha e dos navios (mar, espuma, alvenaria, velas, Jolly Roger). Pequenas e "nearest", como no PS1. */

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function fill(g: CanvasRenderingContext2D, rng: Rng, x0: number, y0: number, w: number, h: number, hex: string, variance: number, alpha = 1) {
  const [r, gg, b] = rgb(hex);
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      const f = 1 + (rng.next() - 0.5) * variance;
      const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
      g.fillStyle = `rgba(${c(r)},${c(gg)},${c(b)},${alpha})`;
      g.fillRect(x, y, 1, 1);
    }
}

export const islandTex = {
  /** Água do mar: base clara (a cor vem dos vértices: fundo × raso), com reflexos. */
  sea: () =>
    canvasTexture(32, (g, rng, s) => {
      fill(g, rng, 0, 0, s, s, '#d8e4e8', 0.12);
      for (let y = 0; y < s; y += 4) fill(g, rng, rng.int(s - 10), y + rng.int(2), 6 + rng.int(5), 1, '#ffffff', 0.05); // reflexos
      for (let k = 0; k < 10; k++) fill(g, rng, rng.int(s - 3), rng.int(s), 3, 1, '#a9bcc4', 0.1);
    }, 41),

  /** Espuma da beira (com transparência): traços brancos ao longo da onda, mais densos no meio da faixa. */
  foam: (seed = 42) =>
    canvasTexture(32, (g, rng, s) => {
      g.clearRect(0, 0, s, s);
      for (let y = 0; y < s; y++) {
        const v = y / (s - 1);
        const dens = Math.max(0, 1 - Math.abs(v - 0.55) * 2.6); // crista da onda no meio
        if (dens <= 0) continue;
        let x = rng.int(4);
        while (x < s) {
          const len = 2 + rng.int(Math.round(4 + dens * 10));
          if (rng.next() < 0.25 + dens * 0.7) {
            const a = (0.35 + 0.6 * dens).toFixed(2);
            g.fillStyle = `rgba(${236 + rng.int(18)},${242 + rng.int(12)},${242 + rng.int(12)},${a})`;
            g.fillRect(x, y, len, 1);
          }
          x += len + 1 + rng.int(Math.round(6 - dens * 5));
        }
      }
    }, seed),

  /** Alvenaria de pedra coralina (fortes espanhóis do Caribe): blocos bege com argamassa, manchas de musgo e umidade. */
  masonry: (seed = 43) =>
    canvasTexture(32, (g, rng, s) => {
      fill(g, rng, 0, 0, s, s, '#8d8270', 0.2); // argamassa
      for (let row = 0; row < 4; row++) {
        const off = row % 2 ? 4 : 0;
        for (let col = -1; col < 4; col++) {
          const x = col * 8 + off + 1, y = row * 8 + 1;
          const tone = ['#c9b994', '#bba982', '#d4c6a2', '#b09d78'][rng.int(4)];
          fill(g, rng, Math.max(0, x), y, Math.min(7, s - Math.max(0, x)), 7, tone, 0.18);
        }
      }
      for (let k = 0; k < 9; k++) fill(g, rng, rng.int(s - 4), rng.int(s - 3), 2 + rng.int(3), 1 + rng.int(3), '#6f7a4a', 0.25); // musgo
      for (let k = 0; k < 5; k++) fill(g, rng, rng.int(s - 2), 0, 1 + rng.int(2), s, '#7c705c', 0.1, 0.35); // escorrido de chuva
    }, seed),

  /** Topo das muralhas e chão de laje. */
  flagstone: (seed = 44) =>
    canvasTexture(16, (g, rng, s) => {
      fill(g, rng, 0, 0, s, s, '#7a7262', 0.2);
      for (let y = 0; y < s; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < s; x += 6) fill(g, rng, x, y, 5, 3, '#a39a82', 0.2);
    }, seed),

  /** Lona de vela, um pouco suja, com costuras verticais e reforço horizontal. */
  sail: (seed = 45) =>
    canvasTexture(32, (g, rng, s) => {
      fill(g, rng, 0, 0, s, s, '#d9cfb3', 0.1);
      for (let x = 0; x < s; x += 4) fill(g, rng, x, 0, 1, s, '#b9ad8e', 0.08);
      fill(g, rng, 0, 10, s, 1, '#a99d7e', 0.08);
      fill(g, rng, 0, 21, s, 1, '#a99d7e', 0.08);
      for (let k = 0; k < 6; k++) fill(g, rng, rng.int(s - 4), rng.int(s - 4), 3, 3, '#b8ab88', 0.15); // manchas
    }, seed),

  /**
   * Jolly Roger genérica (motivo de domínio público): fundo preto, caveira branca e dois ossos cruzados.
   * 64×40 para continuar legível de perto com filtro "nearest".
   */
  jollyRoger: () => {
    const W = 64, H = 40;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0d0d0f';
    g.fillRect(0, 0, W, H);
    // pano gasto
    for (let i = 0; i < 90; i++) {
      g.fillStyle = 'rgba(40,40,44,0.6)';
      g.fillRect((i * 37) % W, (i * 23) % H, 1, 1);
    }
    const bone = '#ecebe2';
    g.strokeStyle = bone;
    g.fillStyle = bone;
    g.lineCap = 'round';
    // ossos cruzados (atrás da caveira)
    g.lineWidth = 3.2;
    for (const [x0, y0, x1, y1] of [[18, 31, 46, 9], [18, 9, 46, 31]] as const) {
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      for (const [x, y] of [[x0, y0], [x1, y1]]) {
        const ox = x < 32 ? -1 : 1;
        g.beginPath(); g.arc(x + ox, y - 1.4, 2, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(x + ox * 0.2, y + 1.6, 2, 0, Math.PI * 2); g.fill();
      }
    }
    // caveira
    g.beginPath(); g.ellipse(32, 17, 8.5, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillRect(27, 21, 10, 6); // maxilar
    g.fillStyle = '#0d0d0f';
    g.beginPath(); g.ellipse(28.6, 17.5, 2.4, 2.7, 0.2, 0, Math.PI * 2); g.fill(); // olhos
    g.beginPath(); g.ellipse(35.4, 17.5, 2.4, 2.7, -0.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(32, 20.5); g.lineTo(30.8, 23); g.lineTo(33.2, 23); g.closePath(); g.fill(); // nariz
    for (let x = 28; x <= 35; x += 2) g.fillRect(x, 25, 1, 2.2); // dentes
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  },

  /** Espelho de popa do galeão: madeira escura, friso dourado e duas fileiras de janelas (acesas à noite pela cor do material). */
  stern: () =>
    canvasTexture(32, (g, rng, s) => {
      fill(g, rng, 0, 0, s, s, '#3e2817', 0.18);
      fill(g, rng, 0, 4, s, 2, '#b38b36', 0.2);
      fill(g, rng, 0, 26, s, 2, '#b38b36', 0.2);
      for (const y of [9, 17])
        for (let x = 3; x < s - 3; x += 6) {
          fill(g, rng, x - 1, y - 1, 5, 6, '#b38b36', 0.15);
          fill(g, rng, x, y, 3, 4, '#f0c46a', 0.15);
          fill(g, rng, x + 1, y, 1, 4, '#5c3a1c', 0.1);
        }
    }, 46),

  /** Tubo de bote inflável: borracha preta com faixa cinza e alças. */
  rubber: () =>
    canvasTexture(16, (g, rng, s) => {
      fill(g, rng, 0, 0, s, s, '#1b1c1f', 0.25);
      fill(g, rng, 0, 7, s, 2, '#4a4d52', 0.15);
      for (let x = 2; x < s; x += 7) fill(g, rng, x, 6, 1, 4, '#0a0a0b', 0.1);
    }, 47),

  /** Madeira pintada do casco (tábuas horizontais). */
  planks: (hex: string, seed = 48) =>
    canvasTexture(16, (g, rng, s) => {
      for (let y = 0; y < s; y++) fill(g, rng, 0, y, s, 1, y % 4 === 3 ? '#1f150c' : hex, 0.16);
      for (let k = 0; k < 6; k++) fill(g, rng, rng.int(s), rng.int(s), 1, 1, '#1f150c', 0.1);
    }, seed),
};
