import type { Brand, Episode } from '../episodes/schema';
import type { Frame } from './entities/types';
import { lintHud } from './hudLint';
import { hash1 } from './rng';
import { glitchBands, subtitle, title, VHS_FONT } from './vhsText';

export type Vars = Record<string, number | string>;

const FONT = VHS_FONT;
/** Linha de base do título grande ("DIA 1"), em px de um quadro 1080 de largura. */
const LABEL_Y = 290;
/** Topo do slot do topo (card), logo abaixo da faixa de objetivo. */
const SLOT_TOP = 190;
/** Altura reservada embaixo para a interface das plataformas (curtir, comentar, descrição). */
const PLATFORM_UI = 400;

/** "ARQUIVO #001" (com prefixo), ou '' se o episódio não tem número de arquivo. */
const archiveTag = (b: Brand, prefix: string) => (b.archive !== undefined ? `${prefix}ARQUIVO #${String(b.archive).padStart(3, '0')}` : '');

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

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Interface sobre o vídeo, desenhada em 2D por cima da imagem PSX: estilo fita VHS / jogo de terror.
 *
 * Regras de clareza (automáticas, valem para todo episódio):
 * - no máximo 2 camadas de texto ao mesmo tempo: uma no "slot do topo" (título grande, card OU painel)
 *   e a legenda embaixo. Faixa VHS e objetivo são moldura discreta e não contam;
 * - card e painel de status nunca juntos (com card, o painel some);
 * - com card ou painel, o título grande ("DIA 2") sai mais cedo e só depois entra o card/painel;
 * - gancho, vinheta e cartão final ocupam o slot do topo e escondem título/card/painel;
 * - nada abaixo de `h - 400` (área da interface das plataformas) e nada no centro da ação,
 *   exceto o cartão final (a cena já acabou).
 */
export class Hud {
  private readonly s: number;
  private readonly def: Episode['hud'];
  private readonly w: number;
  private readonly h: number;
  private readonly hook?: Episode['hook'];
  private readonly brand?: Episode['brand'];

  constructor(ep: Episode) {
    this.def = ep.hud;
    this.w = ep.width;
    this.h = ep.height;
    this.s = ep.width / 1080;
    this.hook = ep.hook;
    this.brand = ep.brand;
    // Avisos de clareza (card longo ou igual à legenda) no console do navegador.
    for (const warn of lintHud(ep)) console.warn('[HUD]', warn);
  }

  draw(g: CanvasRenderingContext2D, f: Frame, vars: Vars): void {
    const { s, w, def } = this;
    const { beat, local } = f.at;
    const t = f.t;
    g.textBaseline = 'alphabetic';

    if (beat.overlay) this.povMask(g, beat.overlay, t);

    const fade = (inAt: number, outAt: number) => clamp01(Math.min((local - inAt) / 0.3, (outAt - local) / 0.3));

    // Abertura (gancho + vinheta) e cartão final: ocupam o slot do topo.
    const total = f.tl.duration;
    const hookA = this.hook ? clamp01(Math.min((t - 0.02) / 0.12, (this.hook.duration - t) / 0.4)) : 0;
    const introD = this.brand?.introDuration ?? 0;
    const introA = this.brand?.intro ? clamp01(Math.min(t / 0.05, (introD - t) / 0.25)) : 0;
    const end = this.brand?.endCard;
    const endStart = end ? total - end.duration : Infinity;
    const endA = end ? clamp01((t - endStart) / 0.4) : 0;
    const topFree = 1 - Math.max(hookA, introA, endA);

    if (def.vhs) {
      g.globalAlpha = 0.85;
      g.font = `${40 * s}px ${FONT}`;
      g.textAlign = 'left';
      this.shadowText(g, 'PLAY ▶', 60 * s, 96 * s);
      g.textAlign = 'right';
      const sec = Math.floor(t);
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

    // Slot do topo: título grande → (card | painel). Nunca os três juntos.
    const checkpoint = beat.checkpoint ?? !!beat.label;
    const hasStats = checkpoint && !beat.card && (def.bars.length > 0 || def.counters.length > 0);
    const followUp = !!beat.card || hasStats; // algo entra depois do título?
    const labelOut = followUp ? 1.7 : 2.8;
    const nextIn = beat.label ? labelOut - 0.05 : 0.15;

    // Título ("DIA 1"): entra com glitch e some (mais cedo se vier card/painel depois).
    if (beat.label) {
      const a = fade(0, labelOut) * topFree;
      if (a > 0) {
        g.globalAlpha = a;
        const text = fmt(def.title, vars);
        const glitch = local < 0.4 ? (hash1(Math.floor(t * 30)) - 0.5) * 40 * s : 0;
        g.font = `${130 * s}px ${FONT}`;
        g.textAlign = 'center';
        const y = LABEL_Y * s;
        if (local < 0.4) {
          g.fillStyle = 'rgba(255,40,40,0.8)';
          g.fillText(text, w / 2 + glitch + 6 * s, y);
          g.fillStyle = 'rgba(40,220,255,0.6)';
          g.fillText(text, w / 2 - glitch - 6 * s, y);
        }
        g.fillStyle = '#000';
        g.fillText(text, w / 2 + 4 * s, y + 4 * s);
        g.fillStyle = '#efe9dc';
        g.fillText(text, w / 2 + glitch, y);
        g.globalAlpha = 1;
      }
    }

    // Painel de status: só nos checkpoints, e nunca junto com card.
    if (hasStats) {
      const a = fade(nextIn, beat.duration - 0.1) * topFree;
      if (a > 0) this.statsPanel(g, vars, t, a, local - nextIn);
    }

    // Card: rótulo curto no slot do topo. A legenda continua falando embaixo.
    if (beat.card) {
      const a = fade(nextIn, beat.duration - 0.15) * topFree;
      if (a > 0) this.card(g, beat.card.title, beat.card.text, local - nextIn, a);
    }

    if (hookA > 0 || introA > 0) this.opening(g, t, hookA, introA);
    if (endA > 0 && end) this.endCard(g, end, t - endStart, endA);

    // Legenda por último: fica nítida mesmo sobre o escurecido do cartão final.
    this.caption(g, beat.caption, local, beat.voiceDuration ?? beat.duration * 0.55, beat.duration);
  }

  /** Abertura: vinheta do canal (glitch) + gancho grande estilo capa ("5 vs 200"), no topo. */
  private opening(g: CanvasRenderingContext2D, t: number, hookA: number, introA: number) {
    const { s, w } = this;
    const a = Math.max(hookA, introA);
    // Escurece o topo para o título ler bem sobre qualquer cena.
    const grd = g.createLinearGradient(0, 0, 0, 620 * s);
    grd.addColorStop(0, `rgba(0,0,0,${0.8 * a})`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, 620 * s);

    const introD = this.brand?.intro ? this.brand.introDuration : 0.4;
    const amount = clamp01(1 - t / Math.max(0.4, introD * 0.8));
    const draw = () => {
      if (introA > 0 && this.brand) {
        g.globalAlpha = introA;
        subtitle(g, w / 2, 205 * s, 50 * s, `${this.brand.channel}${archiveTag(this.brand, ' · ')}`, '#f2ecd8');
      }
      if (hookA > 0 && this.hook) {
        g.globalAlpha = hookA;
        title(g, w / 2, 360 * s, 170 * s, this.hook.title, 1 + 3 * amount);
        if (this.hook.subtitle) subtitle(g, w / 2, 440 * s, 54 * s, this.hook.subtitle);
        if (this.hook.tagline) subtitle(g, w / 2, 500 * s, 46 * s, this.hook.tagline, '#f2ecd8');
      }
      g.globalAlpha = 1;
    };
    glitchBands(g, draw, { y0: 140 * s, y1: 530 * s, width: w, t, amount, scale: s });
  }

  /** Cartão final: nome do canal, arquivo, "inscreva-se" e a pergunta para os comentários. */
  private endCard(g: CanvasRenderingContext2D, end: NonNullable<Brand['endCard']>, local: number, a: number) {
    const { s, w, h } = this;
    const brand = this.brand!;
    g.save();
    g.fillStyle = `rgba(0,0,0,${0.62 * a})`;
    g.fillRect(0, 0, w, h);
    const amount = clamp01(1 - local / 0.5);
    const draw = () => {
      g.globalAlpha = a;
      title(g, w / 2, 640 * s, 112 * s, brand.channel, 1 + 3 * amount);
      const arch = archiveTag(brand, '');
      if (arch) subtitle(g, w / 2, 720 * s, 52 * s, arch, '#f2ecd8');
      // Botão "inscreva-se", pulsando de leve.
      const pulse = 1 + 0.04 * Math.sin(local * 6);
      g.font = `${64 * s * pulse}px ${FONT}`;
      const label = `▶ ${end.cta.toUpperCase()}`;
      const bw = g.measureText(label).width + 70 * s;
      const bh = 92 * s * pulse;
      const by = 790 * s;
      g.fillStyle = '#c81e1e';
      g.fillRect((w - bw) / 2, by, bw, bh);
      g.strokeStyle = '#000';
      g.lineWidth = 5 * s;
      g.strokeRect((w - bw) / 2, by, bw, bh);
      g.textAlign = 'center';
      g.fillStyle = '#fff6e6';
      g.fillText(label, w / 2, by + bh * 0.72);
      title(g, w / 2, 1000 * s, 76 * s, end.prompt.toUpperCase());
      if (end.hint) subtitle(g, w / 2, 1070 * s, 44 * s, `${end.hint.toUpperCase()} ▼`);
      g.globalAlpha = 1;
    };
    glitchBands(g, draw, { y0: 520 * s, y1: 1100 * s, width: w, t: local + 100, amount, scale: s });
    g.restore();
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

  /** Painel compacto no canto superior esquerdo (slot do topo), entra deslizando. */
  private statsPanel(g: CanvasRenderingContext2D, vars: Vars, t: number, alpha: number, local: number) {
    const { s, def } = this;
    const slide = (1 - clamp01(local / 0.3)) * -80 * s;
    const x = 50 * s + Math.min(0, slide), pw = 430 * s;
    const rows = def.bars.length * 62 * s + def.counters.length * 44 * s;
    const y0 = (SLOT_TOP + 40) * s;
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

  /**
   * Card de estratégia como RÓTULO: faixa com a categoria + uma linha curta em maiúsculas,
   * centralizado no slot do topo (a frase completa fica na legenda). Entra com um "corte" de fita.
   */
  private card(g: CanvasRenderingContext2D, head: string, text: string, local: number, alpha: number) {
    const { s, w } = this;
    const maxW = w - 160 * s;
    const headTxt = `▣ ${head.toUpperCase()}`;
    g.font = `${38 * s}px ${FONT}`;
    const headW = g.measureText(headTxt).width;
    g.font = `${56 * s}px ${FONT}`;
    const lines = this.wrap(g, text.toUpperCase().split(/\s+/), maxW - 60 * s).slice(0, 2);
    const textW = Math.max(...lines.map((l) => g.measureText(l).width));
    const cw = Math.min(maxW, Math.max(headW, textW) + 60 * s);
    const lh = 58 * s;
    const ch = 54 * s + lines.length * lh + 14 * s;
    const k = clamp01(local / 0.2);
    const x = (w - cw) / 2 + (1 - k) * -40 * s;
    const y = SLOT_TOP * s;
    g.save();
    g.globalAlpha = alpha * k;
    g.fillStyle = 'rgba(4,10,16,0.8)';
    g.fillRect(x, y, cw, ch);
    g.fillStyle = Math.floor(local * 3) % 2 ? '#1d7fae' : '#2aa2d8';
    g.fillRect(x, y, cw, 50 * s);
    g.textAlign = 'center';
    g.font = `${38 * s}px ${FONT}`;
    g.fillStyle = '#eaf8ff';
    g.fillText(headTxt, x + cw / 2, y + 37 * s);
    g.font = `${56 * s}px ${FONT}`;
    g.fillStyle = '#f2ecd8';
    lines.forEach((l, i) => g.fillText(l, x + cw / 2, y + 50 * s + (i + 0.85) * lh));
    g.strokeStyle = '#2aa2d8';
    g.lineWidth = 3 * s;
    g.strokeRect(x, y, cw, ch);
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
    // Acima da área reservada às plataformas (com folga para a descrição do post).
    const bottom = Math.min(h - 540 * s, h - (PLATFORM_UI + 100) * s);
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
