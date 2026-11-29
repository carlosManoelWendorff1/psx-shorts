import { Engine } from './engine/Engine';
import { episodes } from './episodes';
import { applyVoice, Episode, type VoiceManifest } from './episodes/schema';
import { mountPlayer } from './ui/player';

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
const episode = applyVoice(parsed.data, manifest);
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
  };
} else {
  const mix = `/generated/${id}/mix.wav`;
  const hasAudio = await fetch(mix, { method: 'HEAD' })
    .then((r) => r.ok && (r.headers.get('content-type') ?? '').includes('audio'))
    .catch(() => false);
  mountPlayer(document.getElementById('panel')!, engine, ids, id, hasAudio ? new Audio(mix) : null);
}
