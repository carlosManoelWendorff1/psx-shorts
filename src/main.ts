import { Engine } from './engine/Engine';
import { episodes } from './episodes';
import { applyVoice, Episode, type VoiceManifest } from './episodes/schema';
import { mountPlayer } from './ui/player';
import type { FrameStats } from './qa/frameStats';
import { cameraReport, checkAnchors, contactSheet, sceneStats, type CameraReport, type SheetCell } from './qa/probe';

export interface StudioApi {
  isReady: boolean;
  id: string;
  fps: number;
  duration: number;
  frames: number;
  /** Desenha o quadro i e devolve a imagem (JPEG em data URL). Usado pelo exportador. */
  renderFrame(i: number, quality?: number): string;
  /** Depuração: posição de uma âncora. */
  anchor(name: string, t: number): [number, number, number];
  /** QA: desenha o instante t e mede a câmera (proximidade de malhas, alvo tapado). */
  cameraReport(t: number): CameraReport;
  /** QA: desenha o instante t e devolve a imagem (JPEG), a luminância do quadro 3D e o relatório da câmera. */
  still(t: number, quality?: number): { image: string; stats: { center: FrameStats; full: FrameStats }; camera: CameraReport } | { error: string };
  /** QA: âncoras que não resolvem no instante t. */
  checkAnchors(t: number, targets: string[]): { target: string; error: string }[];
  /** QA: mosaico PNG (data URL). */
  contactSheet(cells: SheetCell[], opts: { tileW: number; cols: number }): Promise<string>;
  /** Depuração: câmera no instante t (posição, direção, fov, plano de corte). */
  camera(t: number): ReturnType<Engine['debugCamera']>;
}

declare global {
  interface Window {
    __studio?: StudioApi;
  }
}

const params = new URLSearchParams(location.search);
const ids = Object.keys(episodes);
const id = params.get('ep') ?? ids[0];
const raw = episodes[id];
if (!raw) throw new Error(`Episódio "${id}" não existe. Disponíveis: ${ids.join(', ')}`);

const parsed = Episode.safeParse(raw);
if (!parsed.success) {
  document.body.innerHTML = `<pre class="error">Roteiro inválido (${id}):\n${parsed.error.issues.map((i) => `• ${i.path.join('.')}: ${i.message}`).join('\n')}</pre>`;
  throw parsed.error;
}
// Narração gerada (npm run voice) estica os beats para caber a fala.
const manifest = await fetch(`/generated/${id}/voice.json`)
  .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? (r.json() as Promise<VoiceManifest>) : null))
  .catch(() => null);
const voiced = applyVoice(parsed.data, manifest);
// `?scale=0.5`: resolução de saída menor (preview rápido). O visual PSX interno não muda.
const scale = Number(params.get('scale') ?? 1);
const episode =
  scale > 0 && scale !== 1
    ? { ...voiced, width: Math.round((voiced.width * scale) / 2) * 2, height: Math.round((voiced.height * scale) / 2) * 2 }
    : voiced;
const canvas = document.getElementById('out') as HTMLCanvasElement;
const engine = new Engine(canvas, episode);
await engine.ready();

if (params.has('render')) {
  document.body.classList.add('render');
  window.__studio = {
    isReady: true,
    id,
    fps: episode.fps,
    duration: engine.duration,
    frames: Math.ceil(engine.duration * episode.fps),
    anchor: (name: string, t: number) => engine.debugAnchor(name, t),
    camera: (t: number) => engine.debugCamera(t),
    renderFrame(i, quality = 0.92) {
      engine.renderAt(i / episode.fps);
      return canvas.toDataURL('image/jpeg', quality);
    },
    cameraReport(t) {
      engine.renderAt(t);
      return cameraReport(engine);
    },
    still(t, quality = 0.85) {
      try {
        engine.renderAt(t);
      } catch (e) {
        return { error: (e as Error).message };
      }
      return { image: canvas.toDataURL('image/jpeg', quality), stats: sceneStats(engine), camera: cameraReport(engine) };
    },
    checkAnchors: (t, targets) => checkAnchors(engine, t, targets),
    contactSheet,
  };
} else {
  const mix = `/generated/${id}/mix.wav`;
  const hasAudio = await fetch(mix, { method: 'HEAD' })
    .then((r) => r.ok && (r.headers.get('content-type') ?? '').includes('audio'))
    .catch(() => false);
  mountPlayer(document.getElementById('panel')!, engine, ids, id, hasAudio ? new Audio(mix) : null);
}
