/**
 * Preview rápido para iterar numa cena: metade da resolução, 15 fps, encode veloz.
 *
 *   npm run preview -- <episodio> --beat 7
 *   npm run preview -- <episodio> --beats 3,5-7 [--scale 0.5] [--fps 15] [--out arquivo.mp4]
 *
 * Sem --beat/--beats/--from/--to, faz o episódio inteiro (ainda bem mais rápido que o render final).
 */
import { parseArgs } from 'node:util';
import { beatsSuffix, resolveSegments } from './lib/cli';
import { renderVideo } from './lib/video';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    from: { type: 'string' },
    to: { type: 'string' },
    beat: { type: 'string' },
    beats: { type: 'string' },
    scale: { type: 'string', default: '0.5' },
    fps: { type: 'string', default: '15' },
  },
});

const id = positionals[0];
if (!id) {
  console.error('Uso: npm run preview -- <episodio> --beat N | --beats 3,5-7 [--scale 0.5] [--fps 15]');
  process.exit(1);
}

const { segments } = await resolveSegments(id, values);
const spec = values.beats ?? values.beat;
await renderVideo({
  id,
  out: values.out ?? `out/${id}/preview${beatsSuffix(spec)}.mp4`,
  crf: '30',
  preset: 'veryfast',
  quality: 0.8,
  segments,
  scale: Number(values.scale),
  fps: Number(values.fps),
});
