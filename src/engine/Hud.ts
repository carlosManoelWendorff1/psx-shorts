import type { Episode } from '../episodes/schema';
import type { Frame } from './entities/types';
import { hash1 } from './rng';

export type Vars = Record<string, number | string>;

const FONT = '"VT323", monospace';

/** Preenche "{chave}" com variáveis; números viram inteiros com separador pt-BR. */
export function fmt(template: string, vars: Vars): string {
  return template.replace(/\{([\w.+]+)\}/g, (_, k: string) => {
    // Soma: {cav.alive+inf.alive}
    if (k.includes('+')) return Math.round(k.split('+').reduce((s, p) => s + Number(vars[p] ?? 0), 0)).toLocaleString('pt-BR');
    const v = vars[k];
    if (v === undefined) return '';
    return typeof v === 'number' ? Math.round(v).toLocaleString('pt-BR') : v;
  });
}

/** Interface sobre o vídeo, desenhada em 2D por cima da imagem PSX: estilo fita VHS / jogo de terror. */
export class Hud {
  private readonly s: number;

  constructor(private readonly def: Episode['hud'], private readonly w: number, private readonly h: number) {
    this.s = w / 1080;
  }

  draw(g: CanvasRenderingContext2D, f: Frame, vars: Vars): void {
    const { s, w, def } = this;
    const { beat, local } = f.at;
    g.textBaseline = 'alphabetic';

    if (beat.overlay) this.povMask(g, beat.overlay, f.t);

    const fade = (inAt: number, outAt: number) => Math.max(0, Math.min(1, (local - inAt) / 0.3, (outAt - local) / 0.3));

    if (def.vhs) {
      g.globalAlpha = 0.85;
      g.font = `${40 * s}px ${FONT}`;
      g.textAlign = 'left';
      this.shadowText(g, 'PLAY ▶', 60 * s, 96 * s);
      g.textAlign = 'right';
      const sec = Math.floor(f.t);
      this.shadowText(g, `SP 0:${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`, w - 60 * s, 96 * s);
      g.globalAlpha = 1;
    }

    // Faixa de objetivo (discreta, logo abaixo do VHS).
    const objective = String(vars.objective ?? '');
    if (objective) {
      g.font = `${34 * s}px ${FONT}`;
      g.textAlign = 'center';
      const txt = `OBJETIVO: ${objective.toUpperCase()}`;
      const tw = g.measureText(txt).width + 36 * s;
      g.fillStyle = 'rgba(120,10,8,0.75)';
      g.fillRect((w - tw) / 2, 120 * s, tw, 42 * s);
      g.fillStyle = '#ffe9c2';
      g.fillText(txt, w / 2, 151 * s);
    }

    // Título ("DIA 1"): entra com glitch e some depois de ~2,5 s.
    if (beat.label) {
      const a = fade(0, 2.8);
      if (a > 0) {
        g.globalAlpha = a;
        const title = fmt(def.title, vars);
        const glitch = local < 0.4 ? (hash1(Math.floor(f.t * 30)) - 0.5) * 40 * s : 0;
        g.font = `${130 * s}px ${FONT}`;
        g.textAlign = 'center';
        const y = 290 * s;
        if (local < 0.4) {
          g.fillStyle = 'rgba(255,40,40,0.8)';
          g.fillText(title, w / 2 + glitch + 6 * s, y);
          g.fillStyle = 'rgba(40,220,255,0.6)';
          g.fillText(title, w / 2 - glitch - 6 * s, y);
        }
        g.fillStyle = '#000';
        g.fillText(title, w / 2 + 4 * s, y + 4 * s);
        g.fillStyle = '#efe9dc';
        g.fillText(title, w / 2 + glitch, y);
        g.globalAlpha = 1;
      }
    }

    // Painel de status: só nos checkpoints (beats com `checkpoint: true`, ou com título, por padrão).
    const checkpoint = beat.checkpoint ?? !!beat.label;
    if (checkpoint && (def.bars.length || def.counters.length)) {
      const a = fade(0.2, beat.duration - 0.1);
      if (a > 0) this.statsPanel(g, vars, f.t, a, local);
    }

    // Com card de estratégia, o card substitui a legenda (a narração continua falando).
    if (beat.card) this.card(g, beat.card.title, beat.card.text, local, this.h - 820 * s);
    else this.caption(g, beat.caption, local, beat.voiceDuration ?? beat.duration * 0.55, beat.duration);
  }

  /** Máscara de primeira pessoa: binóculo (dois círculos) ou luneta (um círculo com retícula). */
  private povMask(g: CanvasRenderingContext2D, kind: 'binoculars' | 'scope', t: number) {
    const { s, w, h } = this;
    const cy = h * 0.47 + Math.sin(t * 1.3) * 6 * s; // respiração
    const cx = w / 2 + Math.sin(t * 0.9) * 5 * s;
    const holes = kind === 'binoculars' ? [[cx - w * 0.22, cy, w * 0.36], [cx + w * 0.22, cy, w * 0.36]] : [[cx, cy, w * 0.44]];
    // Máscara preta com buracos (em um canvas separado, para a união dos círculos ficar aberta).
    this.mask ??= document.createElement('canvas');
    const m = this.mask;
    m.width = w; m.height = h;
    const o = m.getContext('2d')!;
    o.globalCompositeOperation = 'source-over';
    o.fillStyle = '#000';
    o.fillRect(0, 0, w, h);
    o.globalCompositeOperation = 'destination-out';
    for (const [x, y, r] of holes) { o.beginPath(); o.arc(x, y, r, 0, Math.PI * 2); o.fill(); }
    g.save();
    // Vinheta de lente dentro dos círculos.
    const grd = g.createRadialGradient(cx, cy, w * 0.18, cx, cy, w * 0.6);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.drawImage(m, 0, 0);
    g.lineWidth = 2 * s;
    if (kind === 'binoculars') {
      // Escala de distância no centro.
      g.strokeStyle = 'rgba(200,230,200,0.75)';
      g.beginPath(); g.moveTo(cx - 120 * s, cy); g.lineTo(cx + 120 * s, cy); g.stroke();
      for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(cx + i * 30 * s, cy - (i % 2 ? 8 : 16) * s); g.lineTo(cx + i * 30 * s, cy); g.stroke(); }
    } else {
      g.strokeStyle = 'rgba(10,10,10,0.9)';
      g.lineWidth = 3 * s;
      const r = w * 0.44;
      g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx - 20 * s, cy); g.moveTo(cx + 20 * s, cy); g.lineTo(cx + r, cy);
      g.moveTo(cx, cy - r); g.lineTo(cx, cy - 20 * s); g.moveTo(cx, cy + 20 * s); g.lineTo(cx, cy + r); g.stroke();
    }
    g.restore();
  }
  private mask?: HTMLCanvasElement;

  /** Painel compacto no canto superior esquerdo, entra deslizando. */
  private statsPanel(g: CanvasRenderingContext2D, vars: Vars, t: number, alpha: number, local: number) {
    const { s, def } = this;
    const slide = (1 - Math.min(1, (local - 0.2) / 0.3)) * -80 * s;
    const x = 50 * s + Math.min(0, slide), pw = 430 * s;
    const rows = def.bars.length * 62 * s + def.counters.length * 44 * s;
    const y0 = 340 * s;
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(x - 16 * s, y0 - 16 * s, pw + 32 * s, rows + 24 * s);
    let y = y0;
    for (const b of def.bars) {
      const v = Math.max(0, Math.min(100, Number(vars[b.stat] ?? 0)));
      this.bar(g, x, y, pw, b.label, v, b.color, t);
      y += 62 * s;
    }
    g.font = `${36 * s}px ${FONT}`;
    g.textAlign = 'left';
    for (const c of def.counters) {
      this.shadowText(g, fmt(c, vars), x, y + 30 * s);
      y += 44 * s;
    }
    g.restore();
  }

  /** Card de estratégia: cabeçalho piscando + texto, entrando com um "corte" de fita. */
  private card(g: CanvasRenderingContext2D, title: string, text: string, local: number, y: number) {
    const { s, w } = this;
    if (local < 0.15) return;
    const x = 110 * s, cw = w - 220 * s;
    g.font = `${42 * s}px ${FONT}`;
    const lines = this.wrap(g, text.split(/\s+/), cw - 60 * s);
    const lh = 44 * s;
    const h = 72 * s + lines.length * lh;
    const slide = Math.min(1, (local - 0.15) / 0.2);
    g.save();
    g.globalAlpha = slide;
    g.fillStyle = 'rgba(4,10,16,0.82)';
    g.fillRect(x, y, cw, h);
    g.fillStyle = Math.floor(local * 3) % 2 ? '#1d7fae' : '#2aa2d8';
    g.fillRect(x, y, cw, 50 * s);
    g.fillStyle = '#eaf8ff';
    g.textAlign = 'left';
    g.font = `${40 * s}px ${FONT}`;
    g.fillText(`▣ ${title.toUpperCase()}`, x + 20 * s, y + 37 * s);
    g.font = `${42 * s}px ${FONT}`;
    g.fillStyle = '#cfefff';
    lines.forEach((l, i) => g.fillText(l, x + 24 * s, y + 50 * s + (i + 0.95) * lh));
    g.strokeStyle = '#2aa2d8';
    g.lineWidth = 3 * s;
    g.strokeRect(x, y, cw, h);
    g.restore();
  }

  private bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, label: string, v: number, color: string, t: number) {
    const s = this.s;
    const segs = 16, gap = 4 * s, h = 18 * s;
    const segW = (w - gap * (segs - 1)) / segs;
    const filled = Math.ceil((v / 100) * segs);
    const low = v < 20;
    const blink = low && Math.floor(t * 3) % 2 === 0;
    g.font = `${32 * s}px ${FONT}`;
    g.textAlign = 'left';
    this.shadowText(g, label, x, y, low ? '#ff5a4a' : '#efe9dc');
    g.textAlign = 'right';
    this.shadowText(g, `${Math.round(v)}%`, x + w, y, low ? '#ff5a4a' : '#efe9dc');
    for (let i = 0; i < segs; i++) {
      const sx = x + i * (segW + gap);
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(sx, y + 10 * s, segW, h);
      if (i < filled && !blink) {
        g.fillStyle = low ? '#d8322a' : color;
        g.fillRect(sx + 2 * s, y + 12 * s, segW - 4 * s, h - 4 * s);
      }
    }
  }

  /**
   * Legenda sem caixa: texto com contorno, cada palavra surge no ritmo da fala (com um leve fade)
   * e a legenda inteira some suavemente quando a fala termina. "NOME: fala" mostra o nome em destaque.
   */
  private caption(g: CanvasRenderingContext2D, text: string, local: number, revealTime: number, duration: number) {
    if (!text) return;
    const { s, w, h } = this;
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    const m = /^([A-ZÀ-Ú][A-ZÀ-Ú .]{1,24}):\s*(.+)$/.exec(text);
    const name = m ? m[1] : '';
    const words = (m ? m[2] : text).split(/\s+/);

    const t0 = 0.25;
    const reveal = Math.max(0.6, revealTime * 0.92);
    const end = Math.min(duration - 0.1, t0 + revealTime + 0.7);
    const alpha = clamp01((local - t0) / 0.2) * clamp01((end - local) / 0.4);
    if (alpha <= 0) return;

    const size = 64 * s;
    g.font = `${size}px ${FONT}`;
    const lines = this.wrap(g, words, w - 220 * s);
    const lh = size * 1.02;
    const bottom = h - 540 * s;
    const top = bottom - lines.length * lh;
    const space = g.measureText(' ').width;

    g.save();
    g.lineJoin = 'round';
    g.textAlign = 'left';
    if (name) {
      g.font = `${44 * s}px ${FONT}`;
      g.globalAlpha = alpha;
      g.lineWidth = 8 * s;
      g.strokeStyle = 'rgba(0,0,0,0.9)';
      g.strokeText(name, w / 2 - g.measureText(name).width / 2, top - 14 * s);
      g.fillStyle = '#e8c25a';
      g.fillText(name, w / 2 - g.measureText(name).width / 2, top - 14 * s);
      g.font = `${size}px ${FONT}`;
    }
    let idx = 0;
    lines.forEach((line, li) => {
      const lw = line.split(' ');
      let x = w / 2 - g.measureText(line).width / 2;
      const y = top + (li + 0.85) * lh;
      for (const word of lw) {
        const wt = t0 + (idx / words.length) * reveal; // quando esta palavra é dita
        const wa = clamp01((local - wt) / 0.12) * alpha;
        if (wa > 0) {
          g.globalAlpha = wa;
          const rise = (1 - clamp01((local - wt) / 0.12)) * 8 * s; // sobe um pouquinho ao surgir
          g.lineWidth = 10 * s;
          g.strokeStyle = 'rgba(0,0,0,0.92)';
          g.strokeText(word, x, y + rise);
          g.fillStyle = '#f2ede0';
          g.fillText(word, x, y + rise);
        }
        x += g.measureText(word).width + space;
        idx++;
      }
    });
    g.restore();
  }

  private wrap(g: CanvasRenderingContext2D, words: string[], maxW: number): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (g.measureText(test).width > maxW && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  private shadowText(g: CanvasRenderingContext2D, text: string, x: number, y: number, color = '#efe9dc') {
    g.fillStyle = '#000';
    g.fillText(text, x + 4 * this.s, y + 4 * this.s);
    g.fillStyle = color;
    g.fillText(text, x, y);
  }
}
