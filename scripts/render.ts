/**
 * Exporta um episódio para MP4, quadro a quadro (sem travadas, sem depender da velocidade do PC).
 *
 *   npm run render -- <episodio> [--out arquivo.mp4] [--from 0] [--to 10] [--crf 26]
 *   npm run render -- <episodio> --beat 7            só o beat 7 (com o pedaço do áudio)
 *   npm run render -- <episodio> --beats 3,5-7       vários beats, emendados
 *
 * Sobe o Vite, abre o Chrome sem janela, pede cada quadro para a página e manda direto pro ffmpeg.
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
    crf: { type: 'string', default: '26' },
  },
});

const id = positionals[0];
if (!id) {
  console.error('Uso: npm run render -- <episodio> [--out arquivo.mp4] [--from s] [--to s] [--beat N | --beats 3,5-7]');
  process.exit(1);
}

const { segments } = await resolveSegments(id, values);
const spec = values.beats ?? values.beat;
await renderVideo({ id, out: values.out ?? `out/${id}/video${beatsSuffix(spec)}.mp4`, crf: values.crf!, segments });
