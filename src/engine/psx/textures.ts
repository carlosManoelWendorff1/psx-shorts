import * as THREE from 'three';
import { Rng } from '../rng';

/** Texturas procedurais minúsculas (16–32 px), filtradas por "nearest", como as do PS1. Sem arquivos externos. */

type Paint = (g: CanvasRenderingContext2D, rng: Rng, size: number) => void;

export function canvasTexture(size: number, paint: Paint, seed = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  paint(g, new Rng(seed), size);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function style([r, g, b]: [number, number, number], f = 1): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}
function noise(g: CanvasRenderingContext2D, rng: Rng, x0: number, y0: number, w: number, h: number, hex: string, variance: number) {
  const base = rgb(hex);
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      g.fillStyle = style(base, 1 + (rng.next() - 0.5) * variance);
      g.fillRect(x, y, 1, 1);
    }
}
function blotches(g: CanvasRenderingContext2D, rng: Rng, size: number, hex: string, n: number, r: number) {
  const base = rgb(hex);
  for (let i = 0; i < n; i++) {
    const cx = rng.int(size), cy = rng.int(size), rr = 1 + rng.int(r);
    g.fillStyle = style(base, 0.9 + rng.next() * 0.2);
    for (let y = -rr; y <= rr; y++) for (let x = -rr; x <= rr; x++) if (x * x + y * y <= rr * rr) g.fillRect((cx + x + size) % size, (cy + y + size) % size, 1, 1);
  }
}

const GROUND: Record<string, [string, string]> = {
  grass: ['#4f6131', '#3b4a22'],
  dirt: ['#5c4a33', '#463626'],
  snow: ['#c9ced3', '#a9b0b8'],
  sand: ['#a89466', '#8d7a50'],
  ash: ['#55534f', '#3e3c39'],
};

export const tex = {
  ground: (kind: string, seed = 1) =>
    canvasTexture(32, (g, rng, s) => {
      const [a, b] = GROUND[kind] ?? GROUND.grass;
      noise(g, rng, 0, 0, s, s, a, 0.35);
      blotches(g, rng, s, b, 10, 3);
    }, seed),

  tabard: (base: string, trim: string) =>
    canvasTexture(16, (g, rng, s) => {
      noise(g, rng, 0, 0, s, s, base, 0.3);
      noise(g, rng, 6, 0, 4, s, trim, 0.25);
      noise(g, rng, 0, 9, s, 2, '#2a1c10', 0.3); // cinto
    }, 3),

  shield: (base: string, trim: string) =>
    canvasTexture(16, (g, rng, s) => {
      noise(g, rng, 0, 0, s, s, base, 0.25);
      noise(g, rng, 7, 1, 2, s - 2, trim, 0.2);
      noise(g, rng, 2, 6, s - 4, 2, trim, 0.2);
      noise(g, rng, 0, 0, s, 1, '#3a3a3a', 0.2);
      noise(g, rng, 0, s - 1, s, 1, '#3a3a3a', 0.2);
    }, 4),

  metal: () => canvasTexture(16, (g, rng, s) => { noise(g, rng, 0, 0, s, s, '#7b8088', 0.35); noise(g, rng, 0, 7, s, 2, '#1a1a1a', 0.2); }, 5),
  wood: () => canvasTexture(16, (g, rng, s) => { for (let x = 0; x < s; x++) noise(g, rng, x, 0, 1, s, x % 3 ? '#5a3f24' : '#4a321c', 0.15); }, 6),
  skin: () => canvasTexture(8, (g, rng, s) => noise(g, rng, 0, 0, s, s, '#b08566', 0.15), 7),
  bark: () => canvasTexture(16, (g, rng, s) => { noise(g, rng, 0, 0, s, s, '#3b2a1c', 0.4); }, 8),
  foliage: () => canvasTexture(32, (g, rng, s) => { noise(g, rng, 0, 0, s, s, '#1f3220', 0.45); blotches(g, rng, s, '#2c4429', 14, 2); }, 9),
  dark: () => canvasTexture(8, (g, rng, s) => noise(g, rng, 0, 0, s, s, '#1c1c1c', 0.4), 10),

  camo: (base: string, seed = 11) =>
    canvasTexture(32, (g, rng, s) => {
      noise(g, rng, 0, 0, s, s, base, 0.2);
      blotches(g, rng, s, '#3a3420', 8, 4);
      blotches(g, rng, s, '#22241a', 6, 3);
      blotches(g, rng, s, '#6b6a45', 5, 3);
    }, seed),

  horse: (seed = 13) => canvasTexture(16, (g, rng, s) => { noise(g, rng, 0, 0, s, s, '#4a3122', 0.3); blotches(g, rng, s, '#2e1d13', 4, 2); }, seed),
  stone: (seed = 14) => canvasTexture(32, (g, rng, s) => { noise(g, rng, 0, 0, s, s, '#6a6a66', 0.35); blotches(g, rng, s, '#4c4f45', 8, 3); blotches(g, rng, s, '#56663a', 4, 2); }, seed),
  hood: (base: string) => canvasTexture(16, (g, rng, s) => noise(g, rng, 0, 0, s, s, base, 0.3), 15),

  /** Bandeira do Brasil em 24×16. */
  flagBR: () =>
    canvasTexture(24, (g, rng) => {
      noise(g, rng, 0, 0, 24, 24, '#1c7a35', 0.15);
      g.fillStyle = '#f2c919';
      g.beginPath(); g.moveTo(12, 3); g.lineTo(22, 12); g.lineTo(12, 21); g.lineTo(2, 12); g.closePath(); g.fill();
      g.fillStyle = '#1f3c8f';
      g.beginPath(); g.arc(12, 12, 4.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e8e8e8'; g.fillRect(8, 11, 8, 1);
    }, 16),

  /** Espiral do portal. */
  swirl: (hex: string) =>
    canvasTexture(64, (g, rng, s) => {
      const [r, gg, b] = rgb(hex);
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const dx = x - s / 2, dy = y - s / 2;
          const d = Math.sqrt(dx * dx + dy * dy) / (s / 2);
          const a = Math.atan2(dy, dx);
          const v = 0.5 + 0.5 * Math.sin(a * 3 + d * 14 + rng.next() * 0.8);
          const k = Math.max(0, 1 - d) * 0.6 + v * 0.55 + (d < 0.25 ? 0.6 : 0);
          g.fillStyle = `rgb(${Math.min(255, r * k + 40 * v)},${Math.min(255, gg * k)},${Math.min(255, b * k + 30)})`;
          g.fillRect(x, y, 1, 1);
        }
    }, 17),

  /** Calçamento de pedra (pé-de-moleque). */
  cobble: (seed = 21) =>
    canvasTexture(32, (g, rng, s) => {
      noise(g, rng, 0, 0, s, s, '#3a352e', 0.3);
      for (let y = 0; y < s; y += 4)
        for (let x = (y / 4) % 2 ? 2 : 0; x < s; x += 4) noise(g, rng, x, y, 3, 3, rng.next() < 0.5 ? '#6d665a' : '#5a5449', 0.3);
    }, seed),

  /** Fachada colonial: parede caiada + janelas/portas com moldura colorida. `floors` andares, `cols` janelas. */
  facade: (frame: string, wall = '#d8d2c2', floors = 2, cols = 3, seed = 22) =>
    canvasTexture(32, (g, rng, s) => {
      noise(g, rng, 0, 0, s, s, wall, 0.12);
      noise(g, rng, 0, s - 3, s, 3, '#7a7466', 0.2); // barrado
      const fh = Math.floor(s / floors), cw = Math.floor(s / cols);
      for (let f = 0; f < floors; f++)
        for (let c = 0; c < cols; c++) {
          const x = c * cw + Math.floor(cw / 2) - 2, y = f * fh + 3;
          const door = f === floors - 1 && c === Math.floor(cols / 2);
          const h = door ? fh - 3 : Math.floor(fh / 2);
          noise(g, rng, x - 1, y - 1, 6, h + 2, frame, 0.15);
          noise(g, rng, x, y, 4, h, rng.next() < 0.6 ? '#1a1612' : '#e9b85a', 0.2); // algumas janelas acesas
        }
    }, seed),

  /** Telhado de telha colonial. */
  roof: (seed = 23) =>
    canvasTexture(16, (g, rng, s) => {
      for (let y = 0; y < s; y++) noise(g, rng, 0, y, s, 1, y % 3 === 0 ? '#5e2a18' : '#8a3f22', 0.2);
    }, seed),

  /** Fachada de igreja barroca: pedra-sabão + portal + óculo. */
  church: (seed = 24) =>
    canvasTexture(32, (g, rng, s) => {
      noise(g, rng, 0, 0, s, s, '#e3dccb', 0.1);
      noise(g, rng, 0, 0, 3, s, '#8d8466', 0.2);
      noise(g, rng, s - 3, 0, 3, s, '#8d8466', 0.2);
      noise(g, rng, 12, 18, 8, 14, '#5b4a35', 0.2); // portal
      noise(g, rng, 11, 17, 10, 1, '#8d8466', 0.2);
      g.fillStyle = '#e9b85a';
      g.beginPath(); g.arc(16, 9, 3.5, 0, Math.PI * 2); g.fill(); // óculo aceso
      noise(g, rng, 0, 14, s, 1, '#8d8466', 0.2);
    }, seed),

  /** Círculo de transmutação: anéis, símbolos alquímicos (elementos, enxofre, sal, mercúrio) e figuras sagradas. */
  transmutation: (inner: boolean) => {
    const S = 128;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    g.strokeStyle = '#ffffff';
    g.fillStyle = '#ffffff';
    g.lineWidth = 2;
    const C = S / 2;
    const ring = (r: number, w = 2) => { g.lineWidth = w; g.beginPath(); g.arc(C, C, r, 0, Math.PI * 2); g.stroke(); };
    const poly = (n: number, r: number, rot: number) => {
      g.beginPath();
      for (let i = 0; i <= n; i++) { const a = rot + (i / n) * Math.PI * 2; const x = C + Math.sin(a) * r, y = C - Math.cos(a) * r; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    };
    // Pequenos símbolos alquímicos desenhados com linhas.
    const glyph = (x: number, y: number, k: number, size: number) => {
      g.save(); g.translate(x, y); g.lineWidth = 1.5;
      const r = size;
      const tri = (up: boolean) => { g.beginPath(); g.moveTo(0, up ? -r : r); g.lineTo(-r * 0.9, up ? r * 0.7 : -r * 0.7); g.lineTo(r * 0.9, up ? r * 0.7 : -r * 0.7); g.closePath(); g.stroke(); };
      switch (k % 6) {
        case 0: tri(true); break; // fogo
        case 1: tri(false); break; // água
        case 2: tri(true); g.beginPath(); g.moveTo(-r * 0.6, 0); g.lineTo(r * 0.6, 0); g.stroke(); break; // ar
        case 3: tri(false); g.beginPath(); g.moveTo(-r * 0.6, 0); g.lineTo(r * 0.6, 0); g.stroke(); break; // terra
        case 4: g.beginPath(); g.arc(0, 0, r * 0.7, 0, Math.PI * 2); g.moveTo(-r * 0.7, 0); g.lineTo(r * 0.7, 0); g.stroke(); break; // sal
        case 5: g.beginPath(); g.arc(0, -r * 0.1, r * 0.5, 0, Math.PI * 2); g.moveTo(0, r * 0.4); g.lineTo(0, r); g.moveTo(-r * 0.4, r * 0.7); g.lineTo(r * 0.4, r * 0.7); g.moveTo(-r * 0.5, -r * 0.9); g.arc(0, -r * 0.9, r * 0.5, Math.PI, 0, true); g.stroke(); break; // mercúrio
      }
      g.restore();
    };
    if (!inner) {
      ring(C - 2, 3); ring(C - 16, 2); ring(C - 19, 1);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        glyph(C + Math.sin(a) * (C - 9), C - Math.cos(a) * (C - 9), i, 4.5);
      }
      for (let i = 0; i < 48; i++) { // marcações
        const a = (i / 48) * Math.PI * 2;
        g.lineWidth = 1; g.beginPath();
        g.moveTo(C + Math.sin(a) * (C - 19), C - Math.cos(a) * (C - 19));
        g.lineTo(C + Math.sin(a) * (C - 24), C - Math.cos(a) * (C - 24)); g.stroke();
      }
    } else {
      g.lineWidth = 2;
      poly(3, C - 26, 0); poly(3, C - 26, Math.PI); // hexagrama
      ring(C - 40, 2); poly(4, C - 40, Math.PI / 4);
      ring(14, 2); glyph(C, C, 5, 9);
    }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  },

  /** Vela de caravela com a cruz da Ordem de Cristo. */
  sailCross: () =>
    canvasTexture(32, (g, rng, s) => {
      noise(g, rng, 0, 0, s, s, '#d9cfb5', 0.12);
      noise(g, rng, 13, 4, 6, 24, '#a31f1f', 0.15);
      noise(g, rng, 6, 11, 20, 6, '#a31f1f', 0.15);
      noise(g, rng, 15, 6, 2, 20, '#e8e2d0', 0.05); // cruz vazada (branca no centro)
      noise(g, rng, 8, 13, 16, 2, '#e8e2d0', 0.05);
    }, 18),

  /** Água barrenta de rio amazônico. */
  water: (hex: string) =>
    canvasTexture(32, (g, rng, s) => {
      noise(g, rng, 0, 0, s, s, hex, 0.18);
      for (let y = 0; y < s; y += 5) noise(g, rng, rng.int(s - 8), y, 8, 1, '#8a8a6a', 0.2); // reflexos
    }, 19),

  /** Couraça / morrião de aço. */
  steel: () => canvasTexture(16, (g, rng, s) => { noise(g, rng, 0, 0, s, s, '#9aa0a6', 0.25); noise(g, rng, 0, 0, s, 2, '#d0d4d8', 0.1); }, 20),

  /** Pelagem de onça-pintada (rosetas). */
  jaguar: () =>
    canvasTexture(32, (g, rng, s) => {
      noise(g, rng, 0, 0, s, s, '#c8963a', 0.2);
      for (let i = 0; i < 16; i++) {
        const x = rng.int(s), y = rng.int(s);
        g.fillStyle = '#1a120a';
        g.fillRect(x, y, 3, 1); g.fillRect(x, y + 2, 3, 1); g.fillRect(x - 1, y + 1, 1, 1); g.fillRect(x + 3, y + 1, 1, 1);
      }
    }, 25),
  /** Couro de jacaré. */
  caiman: () => canvasTexture(16, (g, rng, s) => { noise(g, rng, 0, 0, s, s, '#3a3f22', 0.35); for (let y = 0; y < s; y += 3) noise(g, rng, 0, y, s, 1, '#22261a', 0.2); }, 26),
  fur: (hex: string, seed = 27) => canvasTexture(8, (g, rng, s) => noise(g, rng, 0, 0, s, s, hex, 0.3), seed),

  /** Lona de barraca, com costuras. */
  canvas: () => canvasTexture(16, (g, rng, s) => { noise(g, rng, 0, 0, s, s, '#c8b98e', 0.15); for (let x = 0; x < s; x += 5) noise(g, rng, x, 0, 1, s, '#8c7d58', 0.1); }, 29),

  flag: (base: string, trim: string) =>
    canvasTexture(16, (g, rng, s) => {
      noise(g, rng, 0, 0, s, s, base, 0.25);
      noise(g, rng, 0, 6, s, 4, trim, 0.2);
    }, 12),
};
