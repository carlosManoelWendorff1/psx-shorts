import type { Engine } from '../engine/Engine';

/** Player de desenvolvimento: tocar/pausar, linha do tempo, pular para cada beat, trocar de episódio, áudio sincronizado. */
export function mountPlayer(panel: HTMLElement, engine: Engine, ids: string[], current: string, audio: HTMLAudioElement | null): void {
  const dur = engine.duration;
  panel.innerHTML = `
    <h1>PSX Shorts</h1>
    <label>Episódio
      <select id="ep">${ids.map((i) => `<option ${i === current ? 'selected' : ''}>${i}</option>`).join('')}</select>
    </label>
    <div class="row">
      <button id="play">▶ Tocar</button>
      <button id="restart">⏮ Início</button>
      <span id="time"></span>
    </div>
    <input id="scrub" type="range" min="0" max="${dur}" step="0.01" value="0" />
    <p class="hint">${audio ? '🔊 Áudio carregado' : `🔇 Sem áudio — rode <code>npm run voice -- ${current}</code> e <code>npm run audio -- ${current}</code>`}</p>
    <div id="beats">${engine.tl.beats
      .map((b) => `<button data-t="${b.start}">${b.label ?? `#${b.index + 1}`} <small>${b.duration.toFixed(1)}s · ${b.caption.slice(0, 48)}</small></button>`)
      .join('')}</div>
    <p class="hint">Espaço = tocar/pausar · ← → = 1 s<br>Vídeo final: <code>npm run make -- ${current}</code></p>`;

  const $ = <T extends HTMLElement>(sel: string) => panel.querySelector(sel) as T;
  const playBtn = $<HTMLButtonElement>('#play');
  const scrub = $<HTMLInputElement>('#scrub');
  const time = $<HTMLSpanElement>('#time');

  let t = 0;
  let playing = false;
  let last = performance.now();

  const setPlaying = (p: boolean) => {
    playing = p;
    playBtn.textContent = p ? '⏸ Pausar' : '▶ Tocar';
    if (audio) {
      if (p) {
        audio.currentTime = t;
        void audio.play().catch(() => undefined);
      } else audio.pause();
    }
  };
  const seek = (v: number) => {
    t = Math.max(0, Math.min(dur, v));
    if (audio) audio.currentTime = t;
    engine.renderAt(t);
  };

  playBtn.onclick = () => setPlaying(!playing);
  $<HTMLButtonElement>('#restart').onclick = () => { seek(0); setPlaying(true); };
  scrub.oninput = () => { setPlaying(false); seek(Number(scrub.value)); };
  $<HTMLSelectElement>('#ep').onchange = (e) => (location.search = `?ep=${(e.target as HTMLSelectElement).value}`);
  $<HTMLDivElement>('#beats').onclick = (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (b) seek(Number(b.dataset.t) + 0.001);
  };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); setPlaying(!playing); }
    if (e.code === 'ArrowRight') seek(t + 1);
    if (e.code === 'ArrowLeft') seek(t - 1);
  });

  const loop = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) {
      // Com áudio, o relógio do áudio manda (sem dessincronizar).
      t = audio && !audio.paused ? audio.currentTime : t + dt;
      if (t >= dur) { t = dur; setPlaying(false); }
      engine.renderAt(t);
    }
    scrub.value = String(t);
    const beat = engine.tl.at(t).beat;
    time.textContent = `${t.toFixed(1)}s / ${dur.toFixed(0)}s · ${beat.label ?? ''}`;
    panel.querySelectorAll('#beats button').forEach((b, i) => b.classList.toggle('on', i === beat.index));
    requestAnimationFrame(loop);
  };
  engine.renderAt(0);
  requestAnimationFrame(loop);
}
