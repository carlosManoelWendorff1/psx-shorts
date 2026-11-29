/**
 * Utilidades puras para QA e preview (testadas em beats.test.ts).
 */

/**
 * Lê uma lista de beats como "3", "3,5-7" ou "2-4,9". Devolve índices únicos e ordenados.
 * Lança erro em entradas inválidas ou fora de 0..count-1.
 */
export function parseBeatList(spec: string, count: number): number[] {
  const out = new Set<number>();
  for (const raw of spec.split(',')) {
    const part = raw.trim();
    if (!part) continue;
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!m) throw new Error(`Beat inválido: "${part}" (use 3 ou 5-7, separados por vírgula)`);
    const a = Number(m[1]);
    const b = m[2] === undefined ? a : Number(m[2]);
    if (b < a) throw new Error(`Intervalo invertido: "${part}"`);
    if (b >= count) throw new Error(`Beat ${b} não existe (o episódio tem ${count} beats: 0 a ${count - 1})`);
    for (let i = a; i <= b; i++) out.add(i);
  }
  if (!out.size) throw new Error('Nenhum beat informado.');
  return [...out].sort((x, y) => x - y);
}

export interface Segment {
  /** Segundos. */
  start: number;
  end: number;
}

/** Junta beats vizinhos em trechos contínuos de tempo. */
export function beatSegments(indices: number[], beats: { start: number; end: number }[]): Segment[] {
  const segs: Segment[] = [];
  let prev = -2;
  for (const i of indices) {
    const b = beats[i];
    if (i === prev + 1 && segs.length) segs[segs.length - 1].end = b.end;
    else segs.push({ start: b.start, end: b.end });
    prev = i;
  }
  return segs;
}

/** Quadros [first, last) de cada trecho; `step` pula quadros (preview a menos fps). */
export function segmentFrames(segs: Segment[], fps: number, totalFrames: number, step = 1): number[] {
  const frames: number[] = [];
  for (const s of segs) {
    const a = Math.max(0, Math.round(s.start * fps));
    const b = Math.min(totalFrames, Math.round(s.end * fps));
    for (let i = a; i < b; i += step) frames.push(i);
  }
  return frames;
}

/** "m:ss.s" para relatórios. */
export function fmtTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

/** Caracteres por segundo que dá para ler numa legenda (padrão de legendagem ~15–17). */
export const READ_CPS = 17;

/**
 * Tempo em que a legenda fica na tela, com as mesmas contas do HUD (`Hud.caption`):
 * aparece em 0,25 s e some 0,7 s depois de a fala terminar (ou no fim do beat).
 */
export function captionWindow(duration: number, voiceDuration?: number): number {
  const reveal = voiceDuration ?? duration * 0.55;
  const t0 = 0.25;
  const end = Math.min(duration - 0.1, t0 + reveal + 0.7);
  return Math.max(0, end - t0);
}

/** Tempo mínimo para ler uma legenda (o nome "FULANO:" não conta). */
export function captionReadTime(caption: string, cps = READ_CPS): number {
  const text = caption.replace(/^([A-ZÀ-Ú][A-ZÀ-Ú .]{1,24}):\s*/, '').trim();
  return text.length / cps;
}

export interface Loudness {
  /** Loudness integrado (LUFS). */
  integrated: number;
  /** Faixa de loudness (LU). */
  lra: number | null;
  /** Pico real (dBTP), se medido. */
  truePeak: number | null;
}

/** Lê o resumo do filtro `ebur128` do ffmpeg (stderr). */
export function parseEbur128(stderr: string): Loudness | null {
  const idx = stderr.lastIndexOf('Summary:');
  if (idx < 0) return null;
  const s = stderr.slice(idx);
  const num = (re: RegExp) => {
    const m = re.exec(s);
    return m ? Number(m[1]) : null;
  };
  const integrated = num(/I:\s*(-?[\d.]+|-inf)\s*LUFS/);
  if (integrated === null || Number.isNaN(integrated)) return null;
  return { integrated, lra: num(/LRA:\s*(-?[\d.]+)\s*LU\b/), truePeak: num(/Peak:\s*(-?[\d.]+)\s*dBFS/) };
}

/** Alvo das plataformas de vídeo curto. */
export const TARGET_LUFS = -14;
export const LUFS_TOLERANCE = 1;
