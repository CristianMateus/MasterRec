import { audioWave } from './audio-wave.mjs';

const maxQueue = 12;

export function createTextToSpeech({ request, getAudio, save }) {
  const panel = document.querySelector('#tts');
  const form = panel.querySelector('form');
  const text = panel.querySelector('textarea');
  const messages = panel.querySelector('#tts-messages');
  const status = panel.querySelector('#tts-status');
  const stop = panel.querySelector('#tts-stop');
  const monitor = panel.querySelector('#tts-monitor');
  const voice = panel.querySelector('#tts-voice');
  const queue = [];
  const rows = new Map();
  const settings = { rate: 1, pause: 2, volume: 65, monitor: true };
  const ranges = { rate: [0.65, 1.5], pause: [0, 20], volume: [0, 100] };
  let available = false;
  let run;
  let current;
  panel.querySelector('[data-tts-setting="volume"]').before(audioWave(() => current?.volume));
  let lastEnded = -Infinity;
  let recent = [];

  function updatePlayback() {
    monitor.checked = settings.monitor;
    if (!current) return;
    current.volume.gain.value = settings.volume / 100;
    current.monitor.gain.value = settings.monitor || current.private ? 1 : 0;
  }

  for (const input of panel.querySelectorAll('[data-tts-setting]')) {
    input.addEventListener('input', () => {
      if (!Number.isFinite(input.valueAsNumber) || !input.validity.valid) return;
      settings[input.dataset.ttsSetting] = input.valueAsNumber;
      updatePlayback();
      save();
    });
  }
  monitor.addEventListener('change', () => {
    settings.monitor = monitor.checked;
    updatePlayback();
    save();
  });

  function readStatus(label) {
    status.textContent = label + (queue.length ? ` · ${queue.length} en cola` : '');
    stop.disabled = !run && !queue.length;
  }

  async function playQueue() {
    const controller = new AbortController();
    run = controller;
    const { signal } = controller;
    try {
      const { audio, mix } = await getAudio();
      let prepared;
      function prepare(job) {
        const rate = settings.rate;
        const ready = request('tts', 'POST', { text: job.text, rate }, signal)
          .then(bytes => audio.decodeAudioData(bytes))
          .then(buffer => ({ buffer }), error => ({ error }));
        return { job, rate, ready };
      }
      function prepareNext() {
        if (!signal.aborted && queue.length && !prepared) prepared = prepare(queue[0]);
      }
      while (queue.length && !signal.aborted) {
        const job = queue.shift();
        readStatus('Preparando voz…');
        const previous = prepared?.job === job ? prepared : prepare(job);
        let result = await previous.ready;
        if (!signal.aborted && previous.rate !== settings.rate) result = await prepare(job).ready;
        prepared = undefined;
        if (signal.aborted) break;
        if (result.error) throw result.error;
        const source = audio.createBufferSource();
        source.buffer = result.buffer;
        const volume = audio.createGain();
        const listen = audio.createGain();
        current = { source, volume, monitor: listen, private: job.private, prepareNext };
        source.connect(volume);
        volume.connect(listen);
        listen.connect(audio.destination);
        if (!job.private) volume.connect(mix);
        updatePlayback();
        const wait = Math.max(0, lastEnded + settings.pause * 1000 - performance.now());
        const ended = new Promise(done => source.addEventListener('ended', done, { once: true }));
        const playing = job.private ? 'Escuchando en privado…' : 'Leyendo al aire…';
        readStatus(wait > 0 ? 'En pausa entre mensajes…' : playing);
        source.start(audio.currentTime + wait / 1000);
        const started = wait > 0 ? setTimeout(() => readStatus(playing), wait) : undefined;
        prepareNext();
        await ended;
        clearTimeout(started);
        source.disconnect();
        volume.disconnect();
        listen.disconnect();
        current = undefined;
        if (!signal.aborted) lastEnded = performance.now();
      }
      readStatus(signal.aborted ? 'Cola detenida.' : 'Listo para leer.');
    } catch (error) {
      if (!signal.aborted) queue.length = 0;
      readStatus(signal.aborted ? 'Cola detenida.' : error.message);
    } finally {
      run = undefined;
      if (queue.length && signal.aborted) void playQueue();
      else {
        queue.length = 0;
        stop.disabled = true;
      }
    }
  }

  function enqueue(value, privatePlayback = false) {
    if (!available) { readStatus('La voz local no está disponible.'); return; }
    const message = value.trim();
    if (!message) return;
    if (queue.length >= maxQueue) { readStatus('La cola está llena.'); return; }
    queue.push({ text: message, private: privatePlayback });
    if (run) {
      current?.prepareNext();
      readStatus(status.textContent.split(' · ')[0]);
    }
    else void playQueue();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    enqueue(text.value, event.submitter?.value === 'private');
  });
  stop.addEventListener('click', () => {
    queue.length = 0;
    run?.abort();
    current?.source.stop();
    lastEnded = -Infinity;
    readStatus('Cola detenida.');
  });

  function renderMessages() {
    const newest = recent.slice(-10).reverse();
    for (const [message, row] of rows) {
      if (!newest.includes(message)) {
        row.remove();
        rows.delete(message);
      }
    }
    // Prepend new messages without rebuilding existing buttons while the operator is using them.
    for (const message of newest.slice().reverse()) {
      if (rows.has(message)) continue;
      const row = document.createElement('li');
      const copy = document.createElement('span');
      copy.textContent = `${message.name} · ${message.type}: ${message.message}`;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Leer al aire';
      button.disabled = !available;
      button.addEventListener('click', () => enqueue(message.message));
      row.append(copy, button);
      messages.prepend(row);
      rows.set(message, row);
    }
    panel.querySelector('#tts-empty').hidden = newest.length > 0;
  }

  panel.addEventListener('toggle', () => { if (panel.open) renderMessages(); });
  void request('tts').then(info => {
    available = info.available;
    voice.textContent = info.voice;
    for (const button of panel.querySelectorAll('button[type="submit"], #tts-messages button')) button.disabled = !available;
    readStatus(available ? 'Listo para leer.' : 'Falta la voz local de Broadcast. Ejecuta Install TTS.ps1.');
  }).catch(() => readStatus('No se pudo comprobar la voz local.'));

  return {
    setMessages(items) {
      recent = items.slice(-10);
      if (panel.open) renderMessages();
    },
    serialize: () => ({ ...settings }),
    restore(saved) {
      for (const input of panel.querySelectorAll('[data-tts-setting]')) {
        const key = input.dataset.ttsSetting;
        const value = saved?.[key];
        const [min, max] = ranges[key];
        if (Number.isFinite(value) && value >= min && value <= max) settings[key] = value;
        input.value = settings[key];
      }
      settings.monitor = saved?.monitor !== false;
      updatePlayback();
    }
  };
}
