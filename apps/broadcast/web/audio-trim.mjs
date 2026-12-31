// Seconds belong to a use of an asset, never to the library file.
export function interval(trim, duration) {
  const start = Number.isFinite(trim?.start) ? Math.max(0, trim.start) : 0;
  const end = Number.isFinite(trim?.end) ? Math.min(trim.end, duration) : duration;
  return start < end ? { start, end } : { start: 0, end: duration };
}

// Keep the same media element and Web Audio routes across seeks and track changes.
const bindings = new WeakMap();
export function trimMedia(media, trim, loop = false, onEnd) {
  bindings.get(media)?.();
  media.loop = !trim && loop;
  if (!trim) return;
  let timer, finished = false;
  const range = () => interval(trim, media.duration);
  function reset() {
    if (!Number.isFinite(media.duration)) return;
    const { start, end } = range();
    if (finished || media.currentTime < start || media.currentTime >= end) media.currentTime = start;
    finished = false;
  }
  function cancel() { clearTimeout(timer); }
  function schedule() {
    cancel();
    if (media.paused || media.seeking || !Number.isFinite(media.duration)) return;
    const { start, end } = range();
    const left = end - media.currentTime;
    if (left <= 0) {
      if (loop) media.currentTime = start;
      else {
        finished = true;
        media.pause();
        onEnd?.();
      }
    } else timer = setTimeout(schedule, Math.max(8, left * 1000 / media.playbackRate));
  }
  function ended() {
    if (!loop) return;
    media.currentTime = range().start;
    void media.play().catch(() => {});
  }
  const listeners = { loadedmetadata: reset, play: reset, playing: schedule, seeked: schedule,
    ratechange: schedule, timeupdate: schedule, pause: cancel, emptied: cancel, ended };
  for (const [event, handler] of Object.entries(listeners)) media.addEventListener(event, handler);
  bindings.set(media, () => {
    cancel();
    for (const [event, handler] of Object.entries(listeners)) media.removeEventListener(event, handler);
    bindings.delete(media);
  });
  reset();
  schedule();
}

export function trimButton(file, trim, save, decode, defaultEnd) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'audio-trim';
  button.disabled = !file;
  function label() {
    button.textContent = trim?.full ? 'Audio completo' : trim ? 'Recortado' : 'Recortar';
    button.title = (file?.name ?? 'Audio no disponible') +
      (Number.isFinite(trim?.start) && Number.isFinite(trim?.end)
        ? ' · ' + trim.start.toFixed(3) + ' – ' + trim.end.toFixed(3) + ' s' : '');
  }
  label();
  button.onclick = () => edit(file, trim, value => {
    trim = value;
    label();
    save(value);
  }, decode, defaultEnd);
  return button;
}

function peaksOf(buffer, count) {
  const peaks = new Float32Array(count);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < count; i++) {
      const end = Math.floor((i + 1) * data.length / count);
      for (let j = Math.floor(i * data.length / count); j < end; j++) {
        peaks[i] = Math.max(peaks[i], Math.abs(data[j]));
      }
    }
  }
  return peaks;
}

async function edit(file, trim, save, decode, defaultEnd) {
  const dialog = document.createElement('dialog');
  dialog.id = 'audio-trim-dialog';
  dialog.onkeydown = event => event.stopPropagation();
  dialog.setAttribute('aria-labelledby', 'trim-heading');
  dialog.innerHTML = `
    <header><h2 id="trim-heading">Recortar audio</h2><div></div></header>
    <p role="status">Preparando la forma de onda…</p>
    <section hidden>
      <canvas width="1200" height="220" aria-label="Arrastra los extremos del intervalo"></canvas>
      <div class="trim-fields">
        <label>Inicio (s)<input type="number" min="0" step="0.001"></label>
        <label>Fin (s)<input type="number" min="0" step="0.001"></label>
        <label>Duración<output></output></label>
      </div>
      <div class="actions"><button type="button">Escuchar en privado</button>
        <button type="button">Restablecer audio completo</button></div>
    </section>
    <footer class="actions"><button type="button">Cancelar</button>
      <button type="button" class="primary" disabled>Aplicar recorte</button></footer>`;
  document.body.append(dialog);
  const [listen, restore, cancel, apply] = dialog.querySelectorAll('button');
  const [from, to] = dialog.querySelectorAll('input');
  const status = dialog.querySelector('p');
  const canvas = dialog.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  let audio, source, frame;
  function stop() {
    cancelAnimationFrame(frame);
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
      source = undefined;
    }
    listen.textContent = 'Escuchar en privado';
  }
  dialog.querySelector('header div').textContent = file.name;
  cancel.onclick = () => dialog.close();
  dialog.onclose = () => {
    stop();
    void audio?.close();
    dialog.remove();
  };
  dialog.showModal();
  try {
    async function decodeFile() {
      const bytes = await file.arrayBuffer();
      if (dialog.open) return new OfflineAudioContext(1, 1, 24000).decodeAudioData(bytes);
    }
    const buffer = await (decode ? decode() : decodeFile());
    if (!dialog.open) return;
    const duration = buffer.duration;
    const total = Math.max(1, Math.round(duration * 1000));
    const peaks = peaksOf(buffer, 600);
    const scale = 96 / Math.max(.01, ...peaks);
    const initial = interval(trim ?? { end: defaultEnd }, duration);
    let start = Math.min(total - 1, Math.round(initial.start * 1000));
    let end = Math.max(start + 1, Math.round(initial.end * 1000));
    const x = ms => 16 + ms / total * 1168;
    function paint(cursor) {
      ctx.fillStyle = '#101622';
      ctx.fillRect(0, 0, 1200, 220);
      ctx.fillStyle = '#193d3c';
      ctx.fillRect(x(start), 0, x(end)-x(start), 220);
      peaks.forEach((peak, i) => {
        const pos = x(i * total / peaks.length);
        ctx.fillStyle = pos >= x(start) && pos <= x(end) ? '#82e4bb' : '#637184';
        const h = Math.max(1, peak * scale);
        ctx.fillRect(pos, 110-h, 1.6, h*2);
      });
      ctx.fillStyle = '#afffd9';
      for (const mark of [x(start), x(end)]) {
        ctx.fillRect(mark-2, 0, 4, 220);
        ctx.fillRect(mark-10, 82, 20, 56);
      }
      if (cursor != null) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(x(cursor), 0, 3, 220);
      }
    }
    function display() {
      stop();
      from.value = (start/1000).toFixed(3);
      to.value = (end/1000).toFixed(3);
      from.max = (end-1)/1000;
      to.min = (start+1)/1000;
      to.max = total/1000;
      dialog.querySelector('output').textContent = ((end-start)/1000).toFixed(3) + ' s';
      paint();
    }
    function move(first, ms) {
      if (Number.isFinite(ms)) {
        if (first) start = Math.max(0, Math.min(end-1, Math.round(ms)));
        else end = Math.min(total, Math.max(start+1, Math.round(ms)));
      }
      display();
    }
    let first;
    const position = event => ((event.clientX - canvas.getBoundingClientRect().left) / canvas.clientWidth * 1200 - 16) / 1168 * total;
    canvas.onpointerdown = event => {
      canvas.setPointerCapture(event.pointerId);
      first = position(event) < (start+end)/2;
      move(first, position(event));
    };
    canvas.onpointermove = event => {
      if (canvas.hasPointerCapture(event.pointerId)) move(first, position(event));
    };
    from.onchange = () => {
      const ms = from.valueAsNumber * 1000;
      if (ms >= end) end = total;
      move(true, ms);
    };
    to.onchange = () => {
      const ms = to.valueAsNumber * 1000;
      if (ms <= start) start = 0;
      move(false, ms);
    };
    restore.onclick = () => { start = 0; end = total; display(); };
    listen.onclick = () => {
      if (source) return display();
      audio ??= new AudioContext();
      void audio.resume();
      source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      source.onended = display;
      const at = audio.currentTime;
      source.start(at, start/1000, (end-start)/1000);
      listen.textContent = 'Detener escucha';
      function tick() {
        paint(start + (audio.currentTime-at)*1000);
        frame = requestAnimationFrame(tick);
      }
      tick();
    };
    apply.onclick = () => {
      dialog.close();
      const range = { start: start/1000, end: end/1000 };
      if (!start && end === total) save(duration > defaultEnd ? { ...range, full: true } : undefined);
      else save(range);
    };
    status.textContent = 'Total ' + (total/1000).toFixed(3) + ' s · Arrastra los marcadores o escribe los tiempos.';
    dialog.querySelector('section').hidden = false;
    apply.disabled = false;
    display();
  } catch {
    status.textContent = 'No se pudo leer el audio. El archivo y el recorte anterior se conservan.';
  }
}
