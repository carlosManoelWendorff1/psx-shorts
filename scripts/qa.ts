/**
 * QA de um episódio sem renderizar o vídeo inteiro.
 *
 *   npm run qa -- <episodio> [--stills 3] [--beats 3,5-7] [--out out/<id>/qa]
 *
 * Para cada beat: tira quadros (início/meio/fim), mede luminância do quadro 3D, testa a câmera
 * (colada/dentro de malha, alvo tapado), âncoras, legenda x tempo e narração. Mede o LUFS do mix.wav.
 * Saída: out/<id>/qa/contact.png, beat-NN.png, report.json e report.md.
 * Sai com código 1 se houver erros (avisos não falham).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { narrationText, type Target } from '../src/episodes/schema';
import { classifyFrame, type FrameStats } from '../src/qa/frameStats';
import type { CameraReport, SheetCell } from '../src/qa/probe';
import {
  captionReadTime,
  captionWindow,
  fmtTime,
  LUFS_TOLERANCE,
  parseBeatList,
  parseEbur128,
  TARGET_LUFS,
  type Loudness,
} from './lib/beats';
import { ffmpeg, genDir, loadEpisode, ROOT } from './lib/episode';
import { dataUrlToBuffer, openStudio } from './lib/studio';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    stills: { type: 'string', default: '3' },
    beats: { type: 'string' },
    beat: { type: 'string' },
    out: { type: 'string' },
  },
});

const id = positionals[0];
if (!id) {
  console.error('Uso: npm run qa -- <episodio> [--stills 1|2|3] [--beats 3,5-7]');
  process.exit(1);
}

type Severity = 'error' | 'warning' | 'info';
interface Issue {
  severity: Severity;
  code: string;
  message: string;
  /** Instante (s) do quadro, quando o problema vem de um quadro. */
  t?: number;
}
interface StillReport {
  t: number;
  where: string;
  file?: string;
  stats?: { center: FrameStats; full: FrameStats };
  camera?: CameraReport;
  error?: string;
}
interface BeatReport {
  index: number;
  start: number;
  end: number;
  label?: string;
  caption: string;
  narrated: boolean;
  voiceDuration?: number;
  pov: boolean;
  overlay?: string;
  stills: StillReport[];
  issues: Issue[];
}

const { ep, tl, manifest } = await loadEpisode(id);
const outDir = resolve(ROOT, values.out ?? `out/${id}/qa`);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(resolve(outDir, 'frames'), { recursive: true });

/** Obstáculo entre câmera e alvo a menos disso (m) vira aviso. */
const OCCLUDER_NEAR = 3;
/** Um objeto cobrindo esta fração da grade central de raios vira aviso. */
const FILL_MAX = 0.75;

const nStills = Math.min(3, Math.max(1, Number(values.stills) || 3));
const spec = values.beats ?? values.beat;
const chosen = spec ? parseBeatList(spec, tl.beats.length) : tl.beats.map((b) => b.index);
const globalIssues: Issue[] = [];

// ── checagens sem página ────────────────────────────────────────────────
const manifestByIndex = new Map((manifest?.beats ?? []).map((b) => [b.index, b]));
const anyNarration = tl.beats.some((b) => narrationText(b));
if (anyNarration && !manifest)
  globalIssues.push({ severity: 'warning', code: 'no-voice', message: `Sem narração gerada (rode \`npm run voice -- ${id}\`). Os tempos abaixo são os mínimos do roteiro.` });

const isAnchor = (x: Target | undefined): x is string => typeof x === 'string';
const entityIds = new Set(ep.entities.map((e) => e.id));

/** Âncoras citadas no beat: câmera e alvos das ações. */
function beatTargets(b: (typeof tl.beats)[number]): string[] {
  const set = new Set<string>();
  const c = b.camera;
  for (const k of [c.from, c.to]) {
    if (!k) continue;
    if (isAnchor(k.look)) set.add(k.look);
    if (isAnchor(k.pos)) set.add(k.pos);
  }
  const walk = (v: unknown) => {
    if (typeof v === 'string') {
      const head = v.split('.')[0];
      if (v.includes('.') && entityIds.has(head)) set.add(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(b.actions);
  return [...set];
}

const reports: BeatReport[] = chosen.map((i) => {
  const b = tl.beats[i];
  const issues: Issue[] = [];
  const narrated = !!narrationText(b);
  if (narrated && manifest) {
    const v = manifestByIndex.get(i);
    if (!v) issues.push({ severity: 'error', code: 'voice-missing', message: 'beat narrado sem fala no voice.json (rode `npm run voice`)' });
    else if (!existsSync(resolve(genDir(id), v.file))) issues.push({ severity: 'error', code: 'voice-file', message: `arquivo de voz não existe: ${v.file}` });
  }
  if (b.caption && !b.card) {
    const need = captionReadTime(b.caption);
    const have = captionWindow(b.duration, b.voiceDuration);
    if (need > have + 0.05)
      issues.push({
        severity: 'warning',
        code: 'caption-long',
        message: `legenda longa: precisa de ~${need.toFixed(1)} s para ler, fica ${have.toFixed(1)} s na tela`,
      });
  }
  return {
    index: i,
    start: b.start,
    end: b.end,
    label: b.label,
    caption: b.card ? `[card] ${b.card.title}: ${b.card.text}` : b.caption,
    narrated,
    voiceDuration: b.voiceDuration,
    pov: isAnchor(b.camera.from.pos) || isAnchor(b.camera.to?.pos),
    overlay: b.overlay,
    stills: [],
    issues,
  };
});

// ── checagens na página ─────────────────────────────────────────────────
const WHERE = nStills === 1 ? ['meio'] : nStills === 2 ? ['início', 'fim'] : ['início', 'meio', 'fim'];
function stillTimes(start: number, end: number): number[] {
  const d = end - start;
  const a = start + Math.min(0.35, d * 0.1);
  const z = end - Math.min(0.25, d * 0.1);
  const m = (start + end) / 2;
  return nStills === 1 ? [m] : nStills === 2 ? [a, z] : [a, m, z];
}

console.log(`▶ QA ${id}: ${reports.length} beats × ${nStills} quadros (${fmtTime(tl.duration)})`);
const { page, close } = await openStudio(id);
const cells: SheetCell[] = [];
try {
  const pageDur = await page.evaluate(() => window.__studio!.duration);
  if (Math.abs(pageDur - tl.duration) > 0.01)
    globalIssues.push({ severity: 'warning', code: 'duration', message: `duração na página (${pageDur.toFixed(2)} s) ≠ roteiro (${tl.duration.toFixed(2)} s)` });

  for (const r of reports) {
    const b = tl.beats[r.index];
    const bad = await page.evaluate((t, targets) => window.__studio!.checkAnchors(t, targets), (b.start + b.end) / 2, beatTargets(b));
    for (const x of bad) r.issues.push({ severity: 'error', code: 'anchor', message: `âncora não resolve: "${x.target}"` });

    const images: string[] = [];
    for (const [n, t] of stillTimes(b.start, b.end).entries()) {
      const where = WHERE[n];
      const res = await page.evaluate((tt) => window.__studio!.still(tt), t);
      if ('error' in res) {
        r.stills.push({ t, where, error: res.error });
        r.issues.push({ severity: 'error', code: 'render', message: `quadro (${where}) falhou: ${res.error}`, t });
        continue;
      }
      const file = `beat-${String(r.index).padStart(2, '0')}-${n}.jpg`;
      writeFileSync(resolve(outDir, 'frames', file), dataUrlToBuffer(res.image));
      images.push(res.image);
      r.stills.push({ t, where, file: `frames/${file}`, stats: res.stats, camera: res.camera });

      // Luminância do centro do quadro 3D (sem HUD nem máscara do binóculo/luneta).
      for (const f of classifyFrame(res.stats.center)) r.issues.push({ severity: f.severity, code: f.code, message: `${f.message} (${where})`, t });

      const cam = res.camera;
      if (r.pov) {
        // POV: a câmera fica de propósito nos olhos do personagem; proximidade é esperada.
        if (cam.nearest !== null) r.issues.push({ severity: 'info', code: 'pov-near', message: `POV: malha a ${cam.nearest.toFixed(2)} m (${cam.nearestWhat}) (${where})`, t });
      } else {
        if (cam.inside) r.issues.push({ severity: 'error', code: 'cam-inside', message: `câmera dentro de malha: ${cam.occluder} (${where})`, t });
        else if (cam.nearest !== null && cam.nearest < 0.12)
          r.issues.push({ severity: 'error', code: 'cam-clip', message: `câmera encostada em ${cam.nearestWhat} (${cam.nearest.toFixed(2)} m) (${where})`, t });
        else if (cam.nearest !== null)
          r.issues.push({ severity: 'warning', code: 'cam-near', message: `câmera colada em ${cam.nearestWhat} (${cam.nearest.toFixed(2)} m) (${where})`, t });
      }
      // Obstáculo perto da câmera tapa boa parte do quadro; longe (árvore no caminho de um plano aberto) só informa.
      if (cam.occluded && !cam.inside) {
        const near = (cam.occluderDist ?? Infinity) < OCCLUDER_NEAR;
        r.issues.push({ severity: near ? 'warning' : 'info', code: 'occluded', message: `alvo tapado: ${cam.occluder} (${where})`, t });
      }
      // Num close normal, o personagem encher o quadro é o objetivo (só informa). Dentro da máscara de
      // binóculo/luneta sobra um círculo pequeno: um objeto só ocupando tudo vira borrão ilegível.
      if (cam.fill.fraction >= FILL_MAX)
        r.issues.push({
          severity: r.overlay ? 'warning' : 'info',
          code: 'fill',
          message: `um só objeto ocupa ${Math.round(cam.fill.fraction * 100)}% do centro (${cam.fill.what})${r.overlay ? `: perto demais para a ${r.overlay === 'scope' ? 'luneta' : 'máscara do binóculo'}, vira borrão` : ''} (${where})`,
          t,
        });
    }

    const errors = r.issues.filter((i) => i.severity === 'error').length;
    const warns = r.issues.filter((i) => i.severity === 'warning').length;
    const title = `#${r.index}  ${fmtTime(r.start)}–${fmtTime(r.end)}${r.label ? `  ${r.label}` : ''}${r.overlay ? `  [${r.overlay}]` : ''}${r.pov ? '  [POV]' : ''}`;
    const cell: SheetCell = {
      images,
      title,
      caption: r.caption,
      issues: dedupe(r.issues.filter((i) => i.severity !== 'info').map((i) => `${i.severity === 'error' ? '✖' : '⚠'} ${i.message}`)),
      severity: errors ? 'error' : warns ? 'warning' : 'ok',
    };
    if (images.length) {
      cells.push(cell);
      const strip = await page.evaluate((c) => window.__studio!.contactSheet([c], { tileW: 360, cols: 1 }), cell);
      writeFileSync(resolve(outDir, `beat-${String(r.index).padStart(2, '0')}.png`), dataUrlToBuffer(strip));
    }
    process.stdout.write(`\r  beat ${r.index + 1}/${tl.beats.length}   `);
  }
  if (cells.length) {
    const sheet = await page.evaluate((c) => window.__studio!.contactSheet(c, { tileW: 150, cols: 6 }), cells);
    writeFileSync(resolve(outDir, 'contact.png'), dataUrlToBuffer(sheet));
  }
  process.stdout.write('\n');
} finally {
  await close();
}

function dedupe(xs: string[]): string[] {
  return [...new Set(xs)];
}

// ── loudness ────────────────────────────────────────────────────────────
let loudness: Loudness | null = null;
const wav = resolve(genDir(id), 'mix.wav');
if (existsSync(wav)) {
  const p = spawnSync(ffmpeg(), ['-hide_banner', '-nostats', '-i', wav, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  loudness = parseEbur128(p.stderr ?? '');
  if (!loudness) globalIssues.push({ severity: 'warning', code: 'lufs', message: 'não consegui medir o loudness do mix.wav' });
  else if (Math.abs(loudness.integrated - TARGET_LUFS) > LUFS_TOLERANCE)
    globalIssues.push({
      severity: 'warning',
      code: 'lufs',
      message: `loudness do mix.wav: ${loudness.integrated.toFixed(1)} LUFS (alvo ${TARGET_LUFS} ±${LUFS_TOLERANCE})`,
    });
  if (loudness?.truePeak != null && loudness.truePeak > -1)
    globalIssues.push({ severity: 'warning', code: 'peak', message: `pico real ${loudness.truePeak.toFixed(1)} dBTP (acima de −1 dBTP pode distorcer)` });
} else globalIssues.push({ severity: 'warning', code: 'no-mix', message: `sem public/generated/${id}/mix.wav (rode \`npm run audio -- ${id}\`)` });

// ── relatório ───────────────────────────────────────────────────────────
const all = [...globalIssues, ...reports.flatMap((r) => r.issues)];
const count = (s: Severity) => all.filter((i) => i.severity === s).length;
const summary = { errors: count('error'), warnings: count('warning'), beats: reports.length, duration: tl.duration };
writeFileSync(
  resolve(outDir, 'report.json'),
  JSON.stringify({ id, generatedAt: new Date().toISOString(), summary, loudness, issues: globalIssues, beats: reports }, null, 2),
);

const icon = (s: Severity) => (s === 'error' ? '✖' : s === 'warning' ? '⚠' : 'ℹ');
const md: string[] = [
  `# QA — ${id}`,
  '',
  `Duração ${fmtTime(tl.duration)} · ${reports.length} beats · **${summary.errors} erro(s)**, ${summary.warnings} aviso(s)`,
  '',
  loudness ? `Loudness: ${loudness.integrated.toFixed(1)} LUFS integrado · LRA ${loudness.lra ?? '?'} LU · pico ${loudness.truePeak ?? '?'} dBTP` : 'Loudness: não medido',
  '',
  '![mosaico](contact.png)',
  '',
];
if (globalIssues.length) md.push('## Geral', '', ...globalIssues.map((i) => `- ${icon(i.severity)} ${i.message}`), '');
md.push('## Beats', '');
for (const r of reports) {
  const shown = r.issues.filter((i) => i.severity !== 'info');
  const status = shown.some((i) => i.severity === 'error') ? '✖' : shown.length ? '⚠' : '✔';
  md.push(`### ${status} #${r.index} · ${fmtTime(r.start)}–${fmtTime(r.end)}${r.label ? ` · ${r.label}` : ''}${r.overlay ? ` · ${r.overlay}` : ''}${r.pov ? ' · POV' : ''}`);
  md.push('', `> ${r.caption || '(sem legenda)'}`, '');
  const lum = r.stills.filter((s) => s.stats).map((s) => `${s.where} ${s.stats!.center.mean.toFixed(2)}/${s.stats!.center.std.toFixed(2)}`);
  if (lum.length) md.push(`Luminância/desvio (centro): ${lum.join(' · ')}`, '');
  md.push(...dedupe(shown.map((i) => `- ${icon(i.severity)} ${i.message}`)));
  md.push('', `![beat ${r.index}](beat-${String(r.index).padStart(2, '0')}.png)`, '');
}
writeFileSync(resolve(outDir, 'report.md'), md.join('\n'));

console.log(`✔ ${summary.errors} erro(s), ${summary.warnings} aviso(s) → ${outDir}`);
for (const i of globalIssues) console.log(`  ${icon(i.severity)} ${i.message}`);
for (const r of reports) {
  const shown = dedupe(r.issues.filter((i) => i.severity !== 'info').map((i) => `${icon(i.severity)} ${i.message}`));
  if (shown.length) console.log(`  #${r.index} ${fmtTime(r.start)}: ${shown.join(' | ')}`);
}
process.exit(summary.errors ? 1 : 0);
