import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import type { Beat, Episode, Mood } from '../../src/episodes/schema';

export interface ResolvedVoice {
  provider: 'edge' | 'elevenlabs' | 'local';
  voice: string;
  rate: string;
  pitch: string;
  volume: string;
  /** Estilo (ElevenLabs): 0 = neutro, 1 = bem expressivo. */
  style: number;
  /** Local: emoção (Chatterbox `exaggeration`). */
  exaggeration: number;
  /** Local: áudio de referência. */
  ref?: string;
  /** Pós-processamento (tom e graves). */
  fx?: { pitch: number; warmth: number; tempo: number };
}

/**
 * Como cada clima altera a fala: soma em velocidade (%), tom (Hz) e volume (%).
 * O tom fica quase parado de propósito: mudar o pitch no TTS é o que mais deixa a voz robótica.
 */
const MOODS: Record<Mood, { rate: number; pitch: number; volume: number; style: number; exaggeration: number }> = {
  calm: { rate: -5, pitch: 0, volume: -5, style: 0.2, exaggeration: 0.35 },
  tense: { rate: -3, pitch: 0, volume: 0, style: 0.5, exaggeration: 0.55 },
  urgent: { rate: 10, pitch: 0, volume: 8, style: 0.7, exaggeration: 0.8 },
  whisper: { rate: -8, pitch: -2, volume: -25, style: 0.4, exaggeration: 0.3 },
  epic: { rate: -7, pitch: 0, volume: 5, style: 0.6, exaggeration: 0.65 },
};

const num = (s: string | undefined) => Number.parseFloat(s ?? '0') || 0;
const signed = (n: number, unit: string) => `${n >= 0 ? '+' : ''}${Math.round(n)}${unit}`;

/** Narrador ou personagem (`beat.speaker`) + clima (`beat.mood`) + ajuste pontual (`beat.voice`). */
export function resolveVoice(ep: Episode, beat: Beat): ResolvedVoice {
  const a = ep.audio;
  const cast = beat.speaker ? a.cast[beat.speaker] : undefined;
  if (beat.speaker && !cast) throw new Error(`Personagem "${beat.speaker}" não está em audio.cast`);
  const base = cast ?? { provider: a.provider, voice: a.voice, rate: a.rate, pitch: a.pitch, ref: a.ref, exaggeration: a.exaggeration, fx: a.fx };
  const m = beat.mood ? MOODS[beat.mood] : { rate: 0, pitch: 0, volume: 0, style: 0.35, exaggeration: 0.5 };
  return {
    provider: base.provider ?? a.provider,
    voice: beat.voice?.name ?? base.voice,
    rate: beat.voice?.rate ?? signed(num(base.rate ?? a.rate) + m.rate, '%'),
    pitch: beat.voice?.pitch ?? signed(num(base.pitch ?? a.pitch) + m.pitch, 'Hz'),
    volume: signed(m.volume, '%'),
    style: m.style,
    exaggeration: base.exaggeration ?? m.exaggeration,
    ref: base.ref,
    fx: base.fx,
  };
}

export async function edgeTTS(v: ResolvedVoice, text: string): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(v.voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(text, { rate: v.rate, pitch: v.pitch, volume: v.volume });
  const chunks: Buffer[] = [];
  await new Promise<void>((res, rej) => {
    audioStream.on('data', (c: Buffer) => chunks.push(c));
    audioStream.on('end', () => res());
    audioStream.on('close', () => res());
    audioStream.on('error', rej);
  });
  tts.close();
  if (!chunks.length) throw new Error(`Edge TTS não devolveu áudio para a voz ${v.voice} (sem internet ou voz inexistente?)`);
  return Buffer.concat(chunks);
}

export async function elevenLabsTTS(v: ResolvedVoice, text: string): Promise<Buffer> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error('Defina ELEVENLABS_API_KEY no arquivo .env (copie de .env.example).');
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.voice}`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.4, similarity_boost: 0.8, style: v.style, use_speaker_boost: true },
    }),
  });
  if (!r.ok) throw new Error(`ElevenLabs respondeu ${r.status}: ${await r.text()}`);
  return Buffer.from(await r.arrayBuffer());
}

export function synthesize(v: ResolvedVoice, text: string): Promise<Buffer> {
  return v.provider === 'elevenlabs' ? elevenLabsTTS(v, text) : edgeTTS(v, text);
}

// ---------- local (Chatterbox) ----------

export interface LocalJob {
  text: string;
  out: string;
  voice: ResolvedVoice;
}

/** Gera várias falas de uma vez com o Chatterbox local (o modelo carrega uma vez só). */
export function localTTS(root: string, jobs: LocalJob[]): void {
  if (!jobs.length) return;
  const dir = resolve(root, 'tools/tts-local');
  const py = resolve(dir, process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python');
  if (!existsSync(py)) throw new Error('TTS local não instalado: crie tools/tts-local/.venv e instale chatterbox-tts (veja o README).');
  const file = resolve(dir, 'jobs.json');
  writeFileSync(
    file,
    JSON.stringify(
      jobs.map((j) => ({
        text: j.text,
        out: j.out,
        lang: 'pt',
        ref: j.voice.ref ? resolve(root, j.voice.ref) : undefined,
        exaggeration: j.voice.exaggeration,
        cfg: j.voice.exaggeration > 0.6 ? 0.3 : 0.5, // mais emoção pede cfg menor (ritmo mais natural)
        seed: 7,
      })),
    ),
  );
  const r = spawnSync(py, [resolve(dir, 'tts.py'), file], { stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  if (r.status !== 0) throw new Error('O TTS local falhou (veja a mensagem acima).');
}

/**
 * Pós-processa uma fala com ffmpeg: abaixa/sobe o tom sem mudar a duração (resample + atempo)
 * e reforça os graves. Retorna o caminho do arquivo tratado (ou o original, sem fx).
 */
export function applyVoiceFx(ffmpegBin: string, file: string, fx?: { pitch: number; warmth: number; tempo?: number }): string {
  if (!fx) return file;
  const out = file.replace(/\.(wav|mp3)$/, '.fx.wav');
  const ratio = Math.pow(2, fx.pitch / 12);
  const tempo = fx.tempo ?? 1;
  const trim = 'silenceremove=start_periods=1:start_threshold=-45dB';
  const filters = [
    // Corta o silêncio no começo e no fim da fala (o TTS deixa sobras que arrastam o ritmo).
    trim, 'areverse', trim, 'areverse',
    // Tom (sem mudar a duração) e velocidade (sem mudar o tom) num passo só.
    // Primeiro em 48 kHz: o asetrate parte dessa taxa (o TTS local sai a 24 kHz; sem isso a fala dobrava de velocidade).
    'aresample=48000', `asetrate=48000*${ratio.toFixed(5)}`, 'aresample=48000', `atempo=${(tempo / ratio).toFixed(5)}`,
    fx.warmth ? `bass=g=${fx.warmth}:f=140:w=0.8` : '',
    fx.warmth ? `equalizer=f=3200:t=q:w=1.2:g=${(-fx.warmth / 3).toFixed(1)}` : '', // tira um pouco do chiado
  ].filter(Boolean);
  const r = spawnSync(ffmpegBin, ['-nostdin', '-y', '-loglevel', 'error', '-i', file, '-ar', '48000', '-af', filters.join(','), out]);
  if (r.status !== 0) throw new Error(`ffmpeg falhou no fx de ${file}`);
  return out;
}
