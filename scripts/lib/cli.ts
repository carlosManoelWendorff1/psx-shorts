import { beatSegments, parseBeatList, type Segment } from './beats';
import { loadEpisode } from './episode';

/**
 * Converte `--beat N` / `--beats 3,5-7` / `--from s --to s` em trechos de tempo.
 * Sem nada: undefined (episódio inteiro).
 */
export async function resolveSegments(
  id: string,
  v: { beat?: string; beats?: string; from?: string; to?: string },
): Promise<{ segments?: Segment[]; beats?: number[] }> {
  const spec = v.beats ?? v.beat;
  if (spec) {
    const { tl } = await loadEpisode(id);
    const beats = parseBeatList(spec, tl.beats.length);
    return { segments: beatSegments(beats, tl.beats), beats };
  }
  if (v.from || v.to) {
    const { tl } = await loadEpisode(id);
    return { segments: [{ start: Number(v.from ?? 0), end: v.to ? Math.min(Number(v.to), tl.duration) : tl.duration }] };
  }
  return {};
}

/** Sufixo do arquivo de saída para um recorte por beats: "-b3", "-b3_5-7". */
export function beatsSuffix(spec: string | undefined): string {
  return spec ? `-b${spec.replace(/\s+/g, '').replace(/,/g, '_')}` : '';
}
