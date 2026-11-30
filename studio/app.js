// Estúdio do Cenário Impossível — interface (sem framework). Fala com scripts/studio.ts.
const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const api = async (path, opts = {}) => {
  const r = await fetch(`/api/${path}`, { headers: { 'content-type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await r.json();
  if (!r.ok) throw new Error(data.erro ?? r.statusText);
  return data;
};
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 2200);
}
async function copiar(texto, btn) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    // Celular via http (sem HTTPS): fallback com textarea.
    const ta = Object.assign(document.createElement('textarea'), { value: texto });
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  if (btn) {
    btn.textContent = 'copiado ✓';
    btn.classList.add('done');
    setTimeout(() => ((btn.textContent = 'copiar'), btn.classList.remove('done')), 1600);
  } else toast('Copiado');
}

const ETAPAS = [['roteiro', 'Roteiro'], ['voz', 'Voz'], ['audio', 'Áudio'], ['video', 'Vídeo'], ['qa', 'QA'], ['capa', 'Capa'], ['textos', 'Textos']];
const fmtDur = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');

// ---------- markdown mínimo (roteiros) ----------
function md(src) {
  const lines = src.replace(/\r/g, '').split('\n');
  const out = [];
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\|/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      i--;
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const body = rows.filter((r) => !/^\|[\s|:-]+\|$/.test(r));
      out.push('<table>' + body.map((r, k) => `<tr>${cells(r).map((c) => (k ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`)).join('')}</tr>`).join('') + '</table>');
    } else if (/^#{1,3} /.test(l)) {
      const n = l.match(/^#+/)[0].length;
      out.push(`<h${n}>${inline(l.slice(n + 1))}</h${n}>`);
    } else if (/^> /.test(l)) out.push(`<blockquote>${inline(l.slice(2))}</blockquote>`);
    else if (/^\s*[-*] /.test(l)) out.push(`<div>• ${inline(l.replace(/^\s*[-*] /, ''))}</div>`);
    else if (l.trim()) out.push(`<p>${inline(l)}</p>`);
  }
  return out.join('\n');
}

// ---------- textos de publicação: cada seção vira cartão com "copiar" ----------
function secoes(texto) {
  const out = [];
  let cur = null;
  for (const l of texto.replace(/\r/g, '').split('\n')) {
    if (/^## /.test(l)) out.push((cur = { titulo: l.slice(3).trim(), corpo: [] }));
    else if (cur) cur.corpo.push(l);
  }
  return out.map((s) => {
    const corpo = s.corpo.join('\n').trim();
    // Listas numeradas/itens viram opções separadas (ex.: 3 títulos); o resto é um bloco só.
    const itens = corpo.split('\n').filter((l) => /^\s*(\d+\.|-)\s+/.test(l));
    const blocoSemCerca = corpo.replace(/^```\w*\n?|```$/gm, '').trim();
    const opcoes = itens.length >= 2 && itens.length === corpo.split('\n').filter((l) => l.trim()).length
      ? itens.map((l) => l.replace(/^\s*(\d+\.|-)\s+/, '').replace(/^\*\*[^*]+\*\*:?\s*/, '').trim())
      : [blocoSemCerca];
    return { titulo: s.titulo, opcoes: opcoes.filter(Boolean) };
  });
}

// ---------- telas ----------
const CATEGORIAS = [['arquivo', 'Arquivos'], ['comedia', 'Comédia'], ['serie', 'Séries'], ['laboratorio', 'Laboratório'], ['todos', 'Todos']];
let filtro = localStorage.getItem('categoria') ?? 'arquivo';

async function telaEpisodios() {
  const eps = await api('episodios');
  const render = () => {
    const lst = eps.filter((e) => (filtro === 'todos' ? true : e.categoria === filtro));
    app.innerHTML = `
      <h1>Episódios</h1>
      <div class="tabs">
        ${CATEGORIAS.map(([k, n]) => `<button data-f="${k}" class="${filtro === k ? 'on' : ''}">${n} <span class="muted">${k === 'todos' ? eps.length : eps.filter((e) => e.categoria === k).length}</span></button>`).join('')}
      </div>
      ${lst.length ? '' : '<p class="muted">Nada nesta prateleira ainda. Crie pela aba Ideias.</p>'}
      <div class="grid">
        ${lst.map((e) => `
          <a class="card ${e.publicado ? 'pub' : ''}" href="#/ep/${e.id}">
            <div class="thumb" style="${e.etapas.capa.ok ? `background-image:url('/arquivos/${e.id}/capa.png?${e.atualizado}')` : ''}">
              ${e.etapas.capa.ok ? '' : `<div class="placeholder">${esc(e.id)}</div>`}
              ${e.publicado ? '<span class="badge pub">● publicado</span>' : e.grupo === 'laboratorio' ? '<span class="badge lab">laboratório</span>' : ''}
            </div>
            <div class="meta">
              <div class="t">${esc(e.titulo)}</div>
              <div class="dots" title="${ETAPAS.map(([k, n]) => `${n}: ${e.etapas[k].ok ? 'ok' : 'falta'}`).join(' · ')}">${ETAPAS.map(([k]) => `<i class="${e.etapas[k].ok ? 'ok' : ''}"></i>`).join('')}</div>
              <div class="muted" style="font-size:12px">${esc(e.id)}${e.duracao ? ` · ${fmtDur(e.duracao)}` : ''}</div>
            </div>
          </a>`).join('')}
      </div>`;
    app.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filtro = b.dataset.f; localStorage.setItem('categoria', filtro); render(); }));
  };
  render();
}

const ACOES = [
  ['tudo', 'Fazer tudo', 'voz → áudio → vídeo', 'primary'],
  ['voz', 'Gerar voz'],
  ['audio', 'Mixar áudio'],
  ['video', 'Renderizar'],
  ['qa', 'Rodar QA'],
  ['capa', 'Gerar capa'],
  ['pacote', 'Montar pacote'],
];

async function telaEpisodio(id) {
  const e = await api(`episodio/${id}`);
  let midia = e.etapas.video.ok ? 'video' : 'capa';
  let editando = false;
  const v = Date.now();
  const render = () => {
    app.innerHTML = `
      <a class="back" href="#/">← episódios</a>
      <h1>${esc(e.titulo)}</h1>
      <div class="steps">${ETAPAS.map(([k, n]) => `<span class="step ${e.etapas[k].ok ? 'ok' : ''}">${n}${e.etapas[k].info ? ` <small>${esc(e.etapas[k].info)}</small>` : ''}</span>`).join('')}
        <span class="step ${e.publicado ? 'ok' : ''}">Publicado${e.publicadoEm ? ` <small>${e.publicadoEm}</small>` : ''}</span></div>
      <div class="ep" style="margin-top:18px">
        <div class="player">
          <div class="media-tabs">
            <button data-m="video" class="${midia === 'video' ? 'on' : ''}">Vídeo</button>
            <button data-m="capa" class="${midia === 'capa' ? 'on' : ''}">Capa</button>
          </div>
          ${midia === 'video'
            ? e.etapas.video.ok ? `<video src="/arquivos/${id}/video.mp4?${v}" controls playsinline preload="metadata" poster="${e.etapas.capa.ok ? `/arquivos/${id}/capa.png?${v}` : ''}"></video>` : '<div class="empty">Sem vídeo ainda.<br>Use “Fazer tudo” ou “Renderizar”.</div>'
            : e.etapas.capa.ok ? `<img class="capa" src="/arquivos/${id}/capa.png?${v}" alt="capa">` : '<div class="empty">Sem capa ainda.<br>Crie <code>capa.ts</code> e use “Gerar capa”.</div>'}
          <div class="row">
            ${e.etapas.video.ok ? `<a class="btn" style="flex:1" href="/arquivos/${id}/video.mp4" download="${id}.mp4">Baixar vídeo</a>` : ''}
            ${e.etapas.capa.ok ? `<a class="btn" style="flex:1" href="/arquivos/${id}/capa.png" download="${id}-capa.png">Baixar capa</a>` : ''}
          </div>
          <button class="btn ${e.publicado ? 'green' : ''}" id="pub">${e.publicado ? '✓ Publicado' : 'Marcar como publicado'}</button>
        </div>
        <div>
          <h2 style="margin-top:0">Produção</h2>
          <div class="actions">${ACOES.map(([k, n, dica, cls]) => `<button class="btn ${cls ?? ''}" data-a="${k}" title="${dica ?? ''}" ${e.job ? 'disabled' : ''}>${n}</button>`).join('')}</div>
          <div class="log" id="log" ${e.job ? '' : 'hidden'}></div>

          <h2>Publicação <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:400">— toque em copiar e cole no app</span></h2>
          <div id="pubbox">
            ${editando
              ? `<textarea id="pubtxt">${esc(e.publicacao)}</textarea><div class="row" style="margin-top:8px"><button class="btn primary" id="salvar">Salvar</button><button class="btn" id="cancelar">Cancelar</button></div>`
              : (secoes(e.publicacao).length ? secoes(e.publicacao).map((s) => `
                <div class="pubsec"><h3>${esc(s.titulo)}${s.opcoes.length > 1 ? `<span class="muted" style="font-weight:400">${s.opcoes.length} opções</span>` : ''}</h3>
                  ${s.opcoes.map((o) => `<div class="pubitem"><div class="txt">${esc(o)}</div><button class="copy" data-c="${esc(o)}">copiar</button></div>`).join('')}
                </div>`).join('') : '<p class="muted">Sem textos ainda.</p>') + '<button class="btn" id="editar">Editar textos</button>'}
          </div>

          ${e.qa ? `<h2>QA</h2>
            <p class="muted">${e.qa.summary.errors} erro(s), ${e.qa.summary.warnings} aviso(s) · ${e.qa.summary.beats} cenas · ${fmtDur(e.qa.summary.duration)}${e.qa.loudness ? ` · ${e.qa.loudness.integrated.toFixed(1)} LUFS` : ''}</p>
            <details><summary>Ver mosaico de quadros</summary><img class="qaimg" loading="lazy" src="/arquivos/${id}/qa/contact.png?${v}" alt="mosaico do QA"></details>` : ''}

          ${e.roteiro ? `<h2>Roteiro</h2><div class="md">${md(e.roteiro)}</div>` : ''}
        </div>
      </div>`;

    app.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { midia = b.dataset.m; render(); }));
    app.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => copiar(b.dataset.c, b)));
    app.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
      try {
        const { job } = await api(`acao/${id}/${b.dataset.a}`, { method: 'POST' });
        e.job = { id: job, acao: b.dataset.a };
        render();
      } catch (err) { toast(err.message); }
    }));
    $('#pub').onclick = async () => {
      Object.assign(e, await api(`episodio/${id}/publicado`, { method: 'POST', body: { publicado: !e.publicado } }));
      render();
    };
    const ed = $('#editar');
    if (ed) ed.onclick = () => { editando = true; render(); };
    const sv = $('#salvar');
    if (sv) sv.onclick = async () => {
      e.publicacao = $('#pubtxt').value;
      await api(`episodio/${id}/publicacao`, { method: 'PUT', body: { texto: e.publicacao } });
      editando = false;
      toast('Textos salvos');
      render();
    };
    const cc = $('#cancelar');
    if (cc) cc.onclick = () => { editando = false; render(); };
    if (e.job) seguirLog(e.job.id, e.job.acao);
  };

  // Log ao vivo de uma ação; ao terminar, recarrega o status.
  let fonte;
  function seguirLog(job, acao) {
    const box = $('#log');
    box.hidden = false;
    box.innerHTML = `<div class="head">▶ ${esc(ACOES.find((a) => a[0] === acao)?.[1] ?? acao)}…</div>`;
    fonte?.close();
    fonte = new EventSource(`/api/log/${job}`);
    fonte.onmessage = async (ev) => {
      const d = JSON.parse(ev.data);
      if (d.line !== undefined) {
        const cls = /✖|erro|Error|falhou/i.test(d.line) ? 'err' : /✔/.test(d.line) ? 'ok' : '';
        box.insertAdjacentHTML('beforeend', `<div class="${cls}">${esc(d.line)}</div>`);
        box.scrollTop = box.scrollHeight;
      }
      if (d.fim) {
        fonte.close();
        box.insertAdjacentHTML('beforeend', `<div class="${d.ok ? 'ok' : 'err'}">${d.ok ? '✔ pronto' : '✖ terminou com erro'}</div>`);
        box.scrollTop = box.scrollHeight;
        toast(d.ok ? 'Pronto!' : 'Terminou com erro');
        const novo = await api(`episodio/${id}`);
        const log = box.innerHTML;
        Object.assign(e, novo, { job: null });
        render();
        const b2 = $('#log');
        b2.hidden = false;
        b2.innerHTML = log;
        b2.scrollTop = b2.scrollHeight;
      }
    };
  }
  render();
  return () => fonte?.close();
}

const FORMATOS = [['versus', 'Versus (longo)'], ['comedia', 'Comédia curta (30–60 s)'], ['serie', 'Série (Portal...)']];
const STATUS = [['ideia', 'Ideia'], ['roteiro', 'Roteirizando'], ['episodio', 'Virou episódio'], ['descartada', 'Descartada']];
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);

const pedido = (i) => `Faça o episódio historias/${i.episodio}/ a partir da ideia "${i.titulo}" (formato: ${FORMATOS.find((f) => f[0] === i.formato)?.[1] ?? i.formato}).${i.notas ? `
Notas: ${i.notas}` : ''}
O roteiro.md já tem a premissa; escreva o roteiro, monte o episodio.ts e rode o QA.`;

async function telaIdeias() {
  let ideias = await api('ideias');
  const eps = await api('episodios').catch(() => []);
  let abrindo = null;
  const sugestao = (i) => {
    if (i.formato === 'comedia') return `comedia-${slug(i.titulo)}`;
    if (i.formato === 'serie') return `serie-${slug(i.titulo)}`;
    const n = Math.max(0, ...eps.map((e) => +(e.id.match(/^arquivo-(\d+)/)?.[1] ?? 0))) + 1;
    return `arquivo-${String(n).padStart(3, '0')}-${slug(i.titulo)}`.slice(0, 60).replace(/-$/, '');
  };
  const render = () => {
    app.innerHTML = `
      <h1>Ideias</h1>
      <form class="newidea" id="nova">
        <input name="titulo" placeholder="Ex.: 100 homens vs 1 urso" required maxlength="200">
        <select name="formato">${FORMATOS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
        <textarea name="notas" placeholder="Notas: variações, piada final, de onde veio a ideia (comentário, conversa...)"></textarea>
        <button class="btn primary">Guardar ideia</button>
      </form>
      <div class="ideas">
        ${ideias.map((i) => `
          <div class="idea ${i.status}">
            <div class="row" style="justify-content:space-between">
              <span class="t">${esc(i.titulo)}</span>
              <span class="row"><span class="chip ${i.formato}">${esc(FORMATOS.find((f) => f[0] === i.formato)?.[1] ?? i.formato)}</span><span class="muted" style="font-size:12px">${i.criada}</span></span>
            </div>
            ${i.notas ? `<div class="n">${esc(i.notas)}</div>` : ''}
            <div class="row">
              <select data-s="${i.id}" style="width:auto">${STATUS.map(([k, n]) => `<option value="${k}" ${i.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
              ${i.episodio ? `<a class="btn" href="#/ep/${i.episodio}">Abrir episódio →</a><button class="btn" data-pedido="${i.id}">Copiar pedido pro Claude</button>` : `<button class="btn" data-ep="${i.id}">Virar episódio</button>`}
            </div>
            ${abrindo === i.id ? `
              <form class="row" data-criar="${i.id}">
                <input name="id" value="${sugestao(i)}" pattern="[a-z0-9][a-z0-9-]*" required style="flex:1;min-width:200px">
                <button class="btn primary">Criar pasta</button>
              </form>
              <div class="muted" style="font-size:12px">Nome da pasta (minúsculas e hífens). Depois copie o pedido e cole na conversa com o Claude.</div>` : ''}
          </div>`).join('') || '<p class="muted">Nenhuma ideia ainda.</p>'}
      </div>`;
    $('#nova').onsubmit = async (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      ideias.unshift(await api('ideias', { method: 'POST', body: Object.fromEntries(f) }));
      render();
      toast('Ideia guardada');
    };
    app.querySelectorAll('[data-s]').forEach((s) => (s.onchange = async () => {
      const i = await api(`ideias/${s.dataset.s}`, { method: 'PUT', body: { status: s.value } });
      ideias = ideias.map((x) => (x.id === i.id ? i : x));
      render();
    }));
    app.querySelectorAll('[data-ep]').forEach((b) => (b.onclick = () => { abrindo = abrindo === b.dataset.ep ? null : b.dataset.ep; render(); app.querySelector('[data-criar] input')?.focus(); }));
    app.querySelectorAll('[data-criar]').forEach((f) => (f.onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = f.querySelector('button');
      btn.disabled = true; btn.textContent = 'Criando…';
      try {
        await api(`ideias/${f.dataset.criar}/episodio`, { method: 'POST', body: { id: f.elements.id.value.trim() } });
        ideias = await api('ideias');
        abrindo = null;
        render();
        toast('Pasta criada. Agora copie o pedido pro Claude.');
      } catch (err) { toast(err.message); btn.disabled = false; btn.textContent = 'Criar pasta'; }
    }));
    app.querySelectorAll('[data-pedido]').forEach((b) => (b.onclick = () => copiar(pedido(ideias.find((x) => x.id === b.dataset.pedido)), b)));
  };
  render();
}

// ---------- rotas ----------
let sair;
async function rota() {
  sair?.();
  sair = undefined;
  const h = location.hash.replace(/^#\/?/, '');
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', (a.dataset.nav === 'ideias') === h.startsWith('ideias')));
  window.scrollTo(0, 0);
  try {
    if (h.startsWith('ep/')) sair = await telaEpisodio(decodeURIComponent(h.slice(3)));
    else if (h.startsWith('ideias')) await telaIdeias();
    else await telaEpisodios();
  } catch (err) {
    app.innerHTML = `<p class="pad">Erro: ${esc(err.message)}</p>`;
  }
}
addEventListener('hashchange', rota);
rota();
