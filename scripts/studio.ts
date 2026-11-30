/**
 * Estúdio: app web local para organizar ideias e episódios e deixar tudo pronto para postar.
 *
 *   npm run studio            → http://localhost:4173 (e o endereço da rede Wi-Fi, para abrir no celular)
 *
 * Lê as pastas historias/ e laboratorio/, calcula o status de cada episódio (roteiro → voz → áudio → vídeo → QA → capa
 * → textos → publicado), serve vídeo/capa/QA e roda os comandos do pipeline (voz, áudio, render, QA, capa, pacote) com o
 * log ao vivo. Ideias ficam em ideias.json (versionado).
 *
 * Só para a rede de casa: sem senha; as ações aceitam apenas ids de episódios existentes e comandos da lista abaixo.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, resolve, sep } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const PORT = Number(process.env.STUDIO_PORT ?? 4173);
const UI = resolve(ROOT, 'studio');
const IDEIAS = resolve(ROOT, 'ideias.json');
const ID = /^[a-z0-9-]+$/;

// ---------- episódios ----------

type Grupo = 'historias' | 'laboratorio';
/** Prateleira do estúdio. Vem do estado.json; sem ele, deduzida do id. */
type Categoria = 'arquivo' | 'comedia' | 'serie' | 'laboratorio';
const CATEGORIA_DO_FORMATO: Record<string, Categoria> = { versus: 'arquivo', comedia: 'comedia', serie: 'serie' };
interface Etapa { ok: boolean; info?: string }
interface Resumo {
  id: string;
  grupo: Grupo;
  categoria: Categoria;
  titulo: string;
  duracao?: number;
  publicado: boolean;
  publicadoEm?: string;
  etapas: Record<'roteiro' | 'voz' | 'audio' | 'video' | 'qa' | 'capa' | 'textos', Etapa>;
  atualizado: number;
}

const read = (f: string) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const mtime = (f: string) => (existsSync(f) ? statSync(f).mtimeMs : 0);

function pasta(id: string): { dir: string; grupo: Grupo } | null {
  if (!ID.test(id)) return null;
  for (const grupo of ['historias', 'laboratorio'] as const) {
    const dir = resolve(ROOT, grupo, id);
    if (existsSync(resolve(dir, 'episodio.ts'))) return { dir, grupo };
  }
  return null;
}

function estado(dir: string): { publicado?: boolean; publicadoEm?: string; categoria?: Categoria } {
  try {
    return JSON.parse(read(resolve(dir, 'estado.json')) || '{}');
  } catch {
    return {};
  }
}

function resumo(id: string): Resumo | null {
  const p = pasta(id);
  if (!p) return null;
  const out = resolve(ROOT, 'out', id);
  const gen = resolve(ROOT, 'public/generated', id);
  const src = read(resolve(p.dir, 'episodio.ts'));
  const titulo = src.match(/title:\s*'([^']*)'/)?.[1] ?? id;
  const qa = (() => {
    try {
      return (JSON.parse(read(resolve(out, 'qa/report.json')) || 'null') as { summary: { errors: number; warnings: number; duration: number } } | null)?.summary ?? null;
    } catch {
      return null;
    }
  })();
  const voz = (() => {
    try {
      const m = JSON.parse(read(resolve(gen, 'voice.json')) || 'null') as { beats: { duration: number }[] } | null;
      return m ? `${m.beats.length} falas` : undefined;
    } catch {
      return undefined;
    }
  })();
  const video = resolve(out, 'video.mp4');
  const st = estado(p.dir);
  const etapas: Resumo['etapas'] = {
    roteiro: { ok: existsSync(resolve(p.dir, 'roteiro.md')) },
    voz: { ok: !!voz, info: voz },
    audio: { ok: existsSync(resolve(gen, 'mix.wav')) },
    video: { ok: existsSync(video), info: existsSync(video) ? `${(statSync(video).size / 1e6).toFixed(0)} MB` : undefined },
    qa: { ok: !!qa && (qa.errors ?? 0) === 0, info: qa ? `${qa.errors ?? 0} erros, ${qa.warnings ?? 0} avisos` : undefined },
    capa: { ok: existsSync(resolve(out, 'capa.png')) },
    textos: { ok: read(resolve(p.dir, 'publicacao.md')).replace(/^#.*$/gm, '').trim().length > 40 },
  };
  const atualizado = Math.max(mtime(resolve(p.dir, 'episodio.ts')), mtime(video), mtime(resolve(p.dir, 'roteiro.md')));
  const categoria: Categoria =
    p.grupo === 'laboratorio' ? 'laboratorio' : st.categoria ?? (id.startsWith('portal') ? 'serie' : id.startsWith('comedia') ? 'comedia' : 'arquivo');
  return { id, grupo: p.grupo, categoria, titulo, duracao: qa?.duration, publicado: !!st.publicado, publicadoEm: st.publicadoEm, etapas, atualizado };
}

function lista(): Resumo[] {
  const ids = (['historias', 'laboratorio'] as const).flatMap((g) => (existsSync(resolve(ROOT, g)) ? readdirSync(resolve(ROOT, g)) : []));
  return ids.map(resumo).filter((r): r is Resumo => !!r).sort((a, b) => b.atualizado - a.atualizado);
}

// ---------- ações (pipeline) ----------

/** Comandos que o estúdio pode rodar, por episódio. */
const ACOES: Record<string, (id: string) => string[]> = {
  voz: (id) => ['run', 'voice', '--', id],
  audio: (id) => ['run', 'audio', '--', id],
  video: (id) => ['run', 'render', '--', id],
  qa: (id) => ['run', 'qa', '--', id],
  capa: (id) => ['run', 'brand', '--', `capa-${id}`],
  tudo: (id) => ['run', 'make', '--', id],
  pacote: (id) => ['run', 'pacote', '--', id],
};

interface Job { id: number; ep: string; acao: string; log: string[]; fim?: number; ok?: boolean; proc?: ChildProcess; ouvintes: Set<ServerResponse> }
const jobs = new Map<number, Job>();
let nextJob = 1;

function rodar(ep: string, acao: string): Job {
  // Um comando por vez por episódio (render e voz usam a GPU).
  const ativo = [...jobs.values()].find((j) => j.ep === ep && j.fim === undefined);
  if (ativo) return ativo;
  const job: Job = { id: nextJob++, ep, acao, log: [], ouvintes: new Set() };
  jobs.set(job.id, job);
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const proc = spawn(npm, ACOES[acao](ep), { cwd: ROOT, shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, FORCE_COLOR: '0' } });
  job.proc = proc;
  const push = (chunk: Buffer) => {
    // Barras de progresso usam \r: guarda só a última versão da linha.
    for (const raw of chunk.toString('utf8').split(/\n/)) {
      const line = raw.split('\r').filter(Boolean).at(-1)?.replace(/\x1b\[[0-9;]*m/g, '');
      if (!line) continue;
      job.log.push(line);
      if (job.log.length > 600) job.log.splice(0, job.log.length - 600);
      for (const res of job.ouvintes) res.write(`data: ${JSON.stringify({ line })}\n\n`);
    }
  };
  proc.stdout!.on('data', push);
  proc.stderr!.on('data', push);
  proc.on('close', (code) => {
    job.fim = Date.now();
    job.ok = code === 0;
    for (const res of job.ouvintes) {
      res.write(`data: ${JSON.stringify({ fim: true, ok: job.ok })}\n\n`);
      res.end();
    }
    job.ouvintes.clear();
  });
  return job;
}

// ---------- ideias ----------

interface Ideia { id: string; titulo: string; formato: 'versus' | 'comedia' | 'serie'; notas: string; status: 'ideia' | 'roteiro' | 'episodio' | 'descartada'; episodio?: string; criada: string }
const lerIdeias = (): Ideia[] => {
  try {
    return JSON.parse(read(IDEIAS) || '[]');
  } catch {
    return [];
  }
};
const salvarIdeias = (l: Ideia[]) => writeFileSync(IDEIAS, JSON.stringify(l, null, 2) + '\n');

// ---------- http ----------

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.md': 'text/plain; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
};

function json(res: ServerResponse, data: unknown, status = 200) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function corpo<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as T;
}

/** Arquivo estático com suporte a Range (o player de vídeo do celular precisa). */
function arquivo(req: IncomingMessage, res: ServerResponse, file: string) {
  if (!existsSync(file) || !statSync(file).isFile()) return json(res, { erro: 'não encontrado' }, 404);
  const size = statSync(file).size;
  const type = TIPOS[extname(file).toLowerCase()] ?? 'application/octet-stream';
  const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${start}-${end}/${size}`, 'accept-ranges': 'bytes', 'content-length': end - start + 1 });
    createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes', 'cache-control': 'no-cache' });
    createReadStream(file).pipe(res);
  }
}

/** Só deixa servir arquivos de dentro de `base` (sem ../). */
const dentro = (base: string, rel: string) => {
  const f = resolve(base, rel);
  return f === base || f.startsWith(base + sep) ? f : null;
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://x');
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);

    if (parts[0] === 'api') {
      const [, what, a, b] = parts;
      if (what === 'episodios' && req.method === 'GET') return json(res, lista());
      if (what === 'episodio' && a && req.method === 'GET') {
        const r = resumo(a);
        const p = pasta(a);
        if (!r || !p) return json(res, { erro: 'episódio não existe' }, 404);
        const ativo = [...jobs.values()].find((j) => j.ep === a && j.fim === undefined);
        return json(res, {
          ...r,
          roteiro: read(resolve(p.dir, 'roteiro.md')),
          publicacao: read(resolve(p.dir, 'publicacao.md')),
          qa: (() => { try { return JSON.parse(read(resolve(ROOT, 'out', a, 'qa/report.json')) || 'null'); } catch { return null; } })(),
          job: ativo ? { id: ativo.id, acao: ativo.acao } : null,
        });
      }
      if (what === 'episodio' && a && b === 'publicado' && req.method === 'POST') {
        const p = pasta(a);
        if (!p) return json(res, { erro: 'episódio não existe' }, 404);
        const { publicado } = await corpo<{ publicado: boolean }>(req);
        writeFileSync(resolve(p.dir, 'estado.json'), JSON.stringify({ ...estado(p.dir), publicado, publicadoEm: publicado ? new Date().toISOString().slice(0, 10) : undefined }, null, 2) + '\n');
        return json(res, resumo(a));
      }
      if (what === 'episodio' && a && b === 'publicacao' && req.method === 'PUT') {
        const p = pasta(a);
        if (!p) return json(res, { erro: 'episódio não existe' }, 404);
        const { texto } = await corpo<{ texto: string }>(req);
        writeFileSync(resolve(p.dir, 'publicacao.md'), texto);
        return json(res, { ok: true });
      }
      if (what === 'acao' && a && b && req.method === 'POST') {
        if (!pasta(a)) return json(res, { erro: 'episódio não existe' }, 404);
        if (!ACOES[b]) return json(res, { erro: 'ação desconhecida' }, 400);
        const job = rodar(a, b);
        return json(res, { job: job.id, acao: job.acao });
      }
      if (what === 'log' && a) {
        const job = jobs.get(Number(a));
        if (!job) return json(res, { erro: 'tarefa não existe' }, 404);
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        for (const line of job.log) res.write(`data: ${JSON.stringify({ line })}\n\n`);
        if (job.fim !== undefined) {
          res.write(`data: ${JSON.stringify({ fim: true, ok: job.ok })}\n\n`);
          return res.end();
        }
        job.ouvintes.add(res);
        req.on('close', () => job.ouvintes.delete(res));
        return;
      }
      if (what === 'ideias' && req.method === 'GET') return json(res, lerIdeias());
      if (what === 'ideias' && !a && req.method === 'POST') {
        const nova = await corpo<Partial<Ideia>>(req);
        const l = lerIdeias();
        const ideia: Ideia = { id: `i${Date.now().toString(36)}`, titulo: String(nova.titulo ?? '').slice(0, 200), formato: nova.formato ?? 'versus', notas: String(nova.notas ?? ''), status: 'ideia', criada: new Date().toISOString().slice(0, 10) };
        l.unshift(ideia);
        salvarIdeias(l);
        return json(res, ideia);
      }
      if (what === 'ideias' && a && req.method === 'PUT') {
        const mud = await corpo<Partial<Ideia>>(req);
        const l = lerIdeias();
        const i = l.findIndex((x) => x.id === a);
        if (i < 0) return json(res, { erro: 'ideia não existe' }, 404);
        l[i] = { ...l[i], ...mud, id: l[i].id };
        salvarIdeias(l);
        return json(res, l[i]);
      }
      if (what === 'ideias' && a && b === 'episodio' && req.method === 'POST') {
        // Ideia → episódio: cria historias/<id>/ com os modelos e põe a ideia no roteiro.
        const { id } = await corpo<{ id: string }>(req);
        if (!ID.test(id ?? '')) return json(res, { erro: 'id inválido (minúsculas, números e hífens)' }, 400);
        if (pasta(id)) return json(res, { erro: 'já existe um episódio com esse id' }, 400);
        const l = lerIdeias();
        const ideia = l.find((x) => x.id === a);
        if (!ideia) return json(res, { erro: 'ideia não existe' }, 404);
        const r = await new Promise<number>((ok) => spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'novo', '--', id], { cwd: ROOT, shell: process.platform === 'win32', stdio: 'ignore' }).on('close', (c) => ok(c ?? 1)));
        if (r !== 0) return json(res, { erro: 'não consegui criar a pasta' }, 500);
        const rot = resolve(ROOT, 'historias', id, 'roteiro.md');
        writeFileSync(rot, read(rot).replace('## Premissa\n', `## Premissa\n${ideia.titulo}\n\n${ideia.notas}\n`).replace(/^# .*$/m, `# ${ideia.titulo}`));
        writeFileSync(resolve(ROOT, 'historias', id, 'estado.json'), JSON.stringify({ categoria: CATEGORIA_DO_FORMATO[ideia.formato] ?? 'arquivo' }, null, 2) + '\n');
        Object.assign(ideia, { status: 'episodio', episodio: id });
        salvarIdeias(l);
        return json(res, { ok: true, episodio: id });
      }
      return json(res, { erro: 'rota desconhecida' }, 404);
    }

    // Arquivos de um episódio: /arquivos/<id>/video.mp4, capa.png, qa/contact.png...
    if (parts[0] === 'arquivos' && parts[1] && ID.test(parts[1])) {
      const f = dentro(resolve(ROOT, 'out', parts[1]), parts.slice(2).join('/'));
      return f ? arquivo(req, res, f) : json(res, { erro: 'proibido' }, 403);
    }
    // Interface (studio/).
    const f = dentro(UI, parts.length ? parts.join('/') : 'index.html');
    return f && existsSync(f) ? arquivo(req, res, f) : arquivo(req, res, resolve(UI, 'index.html'));
  } catch (e) {
    json(res, { erro: (e as Error).message }, 500);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  const lan = Object.values(networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal)?.address;
  console.log(`\n  Estúdio do Cenário Impossível\n  ▸ neste PC:  http://localhost:${PORT}`);
  if (lan) console.log(`  ▸ no celular (mesma rede Wi-Fi):  http://${lan}:${PORT}`);
  console.log('  (Ctrl+C para fechar)\n');
});
