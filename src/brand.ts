/**
 * Identidade visual do canal renderizada com o próprio motor (mesma cara dos vídeos).
 *   /brand.html?kind=avatar | logo | banner | capa
 * Exportação: `npm run brand` → out/branding/*.png
 */
import { Engine } from './engine/Engine';
import { episodes } from './episodes';
import { Episode, type EpisodeInput } from './episodes/schema';
import { CHANNEL, outlined, rec, subtitle, title, VHS_FONT as FONT } from './engine/vhsText';

declare global {
  interface Window {
    __brand?: { ready: boolean; png: () => string };
  }
}

const kind = new URLSearchParams(location.search).get('kind') ?? 'banner';
const base = episodes['piloto-selva-vs-caravelas'];

/** Atores escondidos/visíveis em todas as peças. */
const CAST = {
  pt: { hidden: true },
  patrulha: { hidden: true },
  acampamento: { built: 1 },
  guardas: { torches: true },
  sentinela: { torches: true },
};

interface Shot {
  /** Episódio de onde vem o cenário (padrão: o piloto). */
  episode?: string;
  width: number;
  height: number;
  psxHeight: number;
  beat: EpisodeInput['beats'][number];
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void;
}

const SHOTS: Record<string, Shot> = {
  // Avatar: o rosto caricato do Sgt. Bento, pintura de guerra, olhando para a câmera.
  avatar: {
    width: 800, height: 800, psxHeight: 420,
    beat: {
      duration: 1, caption: '', narration: '',
      env: { night: 0, fog: -0.3 },
      actions: { ...CAST, selva: { pose: 'crouch', face: 40 } },
      camera: { from: { look: 'selva.m3.head', orbit: { dist: 3.1, yaw: 40, height: 0.12 }, fov: 30 }, shake: 0 },
    },
    draw: (g, w, h) => vignette(g, w, h, 0.5),
  },
  // Logo (letreiro) sobre a selva escura.
  logo: {
    width: 1600, height: 900, psxHeight: 450,
    beat: {
      duration: 1, caption: '', narration: '',
      env: { night: 0.35, fog: -0.4 },
      actions: { ...CAST, selva: { pose: 'proneAim', face: 40 } },
      camera: { from: { pos: [-21, 4.5, -8], look: [2, 3, 28], fov: 40 }, shake: 0 },
    },
    draw: (g, w, h) => {
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(0, 0, w, h);
      title(g, w / 2, h * 0.5, w * 0.1, CHANNEL);
      subtitle(g, w / 2, h * 0.66, w * 0.032, 'BATALHAS IMPOSSÍVEIS · DECIDIDAS NA ESTRATÉGIA');
    },
  },
  // Banner 2560×1440. Texto dentro da área segura central (1546×423), que aparece em todos os aparelhos.
  banner: {
    width: 2560, height: 1440, psxHeight: 720,
    beat: {
      duration: 1, caption: '', narration: '',
      env: { night: 0.25, fog: -0.6 },
      actions: { ...CAST, selva: { pose: 'proneAim', face: 40 } },
      camera: { from: { pos: [-21, 4.8, -8], look: [2, 3.5, 30], fov: 40 }, shake: 0 },
    },
    draw: (g, w, h) => {
      // Faixa escura atrás do texto, só na área segura.
      const sh = 423, sy = (h - sh) / 2;
      const grd = g.createLinearGradient(0, sy - 120, 0, sy + sh + 120);
      grd.addColorStop(0, 'rgba(0,0,0,0)');
      grd.addColorStop(0.25, 'rgba(0,0,0,0.6)');
      grd.addColorStop(0.75, 'rgba(0,0,0,0.6)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(0, sy - 120, w, sh + 240);
      title(g, w / 2, h / 2 + 30, 170, CHANNEL);
      subtitle(g, w / 2, h / 2 + 140, 52, 'BATALHAS IMPOSSÍVEIS · DECIDIDAS NA ESTRATÉGIA · NOVO ARQUIVO TODA SEMANA');
      rec(g, w / 2 - 773 + 40, sy + 60, 1.6);
      g.font = `64px ${FONT}`;
      g.textAlign = 'right';
      outlined(g, 'ARQUIVO #001', w / 2 + 773 - 40, sy + 92, '#efe9dc', 6);
    },
  },
  // Capa vertical para o Short (TikTok/Instagram permitem enviar capa).
  capa: {
    width: 1080, height: 1920, psxHeight: 640,
    beat: {
      duration: 1, caption: '', narration: '',
      env: { night: 0.3, fog: -0.3 },
      actions: { ...CAST, selva: { poses: ['proneAim', 'proneBinoculars', 'proneAim', 'proneAim', 'proneAim'], face: 40 } },
      camera: { from: { look: 'selva', orbit: { dist: 5.5, yaw: 220, height: 2.4 }, fov: 56 }, shake: 0 },
    },
    draw: (g, w, h) => {
      const top = g.createLinearGradient(0, 0, 0, h * 0.42);
      top.addColorStop(0, 'rgba(0,0,0,0.85)');
      top.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = top;
      g.fillRect(0, 0, w, h * 0.42);
      const bot = g.createLinearGradient(0, h * 0.62, 0, h);
      bot.addColorStop(0, 'rgba(0,0,0,0)');
      bot.addColorStop(1, 'rgba(0,0,0,0.85)');
      g.fillStyle = bot;
      g.fillRect(0, h * 0.62, w, h * 0.38);
      title(g, w / 2, 250, 170, '5 vs 200');
      subtitle(g, w / 2, 340, 58, 'GUERREIROS DE SELVA × PORTUGUESES');
      title(g, w / 2, h - 330, 150, '30 DIAS');
      subtitle(g, w / 2, h - 240, 58, 'NA AMAZÔNIA');
      rec(g, 60, 70, 1.4);
    },
  },
  // Capa do Arquivo #002: os seis na praia, de costas, mirando o galeão em chamas na enseada.
  'capa-002': {
    episode: 'arquivo-002-bope-vs-piratas',
    width: 1080, height: 1920, psxHeight: 640,
    beat: {
      duration: 1, caption: '', narration: '',
      env: { night: 0.55, fog: -0.2 },
      actions: {
        ...Object.fromEntries(['capitao', 'sentinelas', 'dormindo', 'remadores1', 'remadores2', 'desembarque', 'rendidos'].map((id) => [id, { hidden: true }])),
        galeao: { fire: 0.75, lanterns: true },
        opFinal: { hidden: false, poses: ['aim', 'crouchAim', 'aim', 'aim', 'crouchAim', 'aim'] },
      },
      camera: { from: { look: 'opFinal', orbit: { dist: 7, yaw: 145, height: 1.6 }, fov: 62 }, shake: 0 },
    },
    draw: (g, w, h) => {
      const top = g.createLinearGradient(0, 0, 0, h * 0.42);
      top.addColorStop(0, 'rgba(0,0,0,0.85)');
      top.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = top;
      g.fillRect(0, 0, w, h * 0.42);
      const bot = g.createLinearGradient(0, h * 0.62, 0, h);
      bot.addColorStop(0, 'rgba(0,0,0,0)');
      bot.addColorStop(1, 'rgba(0,0,0,0.85)');
      g.fillStyle = bot;
      g.fillRect(0, h * 0.62, w, h * 0.38);
      title(g, w / 2, 250, 170, '6 vs 120');
      subtitle(g, w / 2, 340, 58, 'BOPE × PIRATAS DO CARIBE');
      title(g, w / 2, h - 330, 150, '7 DIAS');
      subtitle(g, w / 2, h - 240, 58, 'NUMA ILHA');
      rec(g, 60, 70, 1.4);
    },
  },
};

// Tipografia "fita VHS" (título, subtítulo, REC): compartilhada com o HUD em src/engine/vhsText.ts.

function vignette(g: CanvasRenderingContext2D, w: number, h: number, k: number) {
  const r = g.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.72);
  r.addColorStop(0, 'rgba(0,0,0,0)');
  r.addColorStop(1, `rgba(0,0,0,${k})`);
  g.fillStyle = r;
  g.fillRect(0, 0, w, h);
}

// ---------- render ----------

const shot = SHOTS[kind];
if (!shot) throw new Error(`Peça desconhecida: ${kind}`);
const ep = Episode.parse({
  ...(shot.episode ? episodes[shot.episode] : base),
  width: shot.width,
  height: shot.height,
  psx: { height: shot.psxHeight },
  hud: { vhs: false, bars: [], counters: [] },
  // As peças estáticas desenham o próprio texto: sem gancho, vinheta ou cartão final do vídeo.
  hook: undefined,
  brand: undefined,
  beats: [shot.beat],
});
const canvas = document.getElementById('out') as HTMLCanvasElement;
const engine = new Engine(canvas, ep);
await engine.ready();
engine.renderAt(0.5);
const g = canvas.getContext('2d')!;
shot.draw(g, shot.width, shot.height);
window.__brand = { ready: true, png: () => canvas.toDataURL('image/png') };
