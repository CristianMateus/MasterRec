import { audioWave } from './audio-wave.mjs';
import { chatSpeech, phrases, filteredSpeech } from './chat-policy.mjs';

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
  const auto = panel.querySelector('#tts-auto');
  const all = panel.querySelector('#tts-all');
  const quick = document.querySelector('#quick-voice');
  auto.checked = all.checked = false;
  quick.value = 'off';
  panel.querySelector('#tts-policy').textContent = 'Solo frases exactas, sin nombres, cada 8 s como máximo. Revisa las demás antes de leerlas. Frases aprobadas · ' + phrases.join(', ') + '.';
  let lastAutomatic = -Infinity;
  let activeJob;
  // At most one decoded buffer per fixed phrase, never viewer-provided text.
  const phraseAudio = new Map();
  const queue = [];
  const rows = new Map();
  const settings = { style: 'classic', rate: 1, pause: 2, volume: 65, monitor: true };
  voice.onchange = () => {
    settings.style = voice.value;
    save();
  };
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
        const { rate, style } = job;
        const cached = job.automatic === 'fixed' && phraseAudio.get(job.text);
        if (cached?.rate === rate && cached.style === style) return { job, rate, style, ready: Promise.resolve(cached) };
        const ready = request('tts', 'POST', { text: job.text, rate, style }, signal)
          .then(bytes => audio.decodeAudioData(bytes))
          .then(buffer => {
            if (job.automatic === 'fixed' && !job.cancelled && !signal.aborted) phraseAudio.set(job.text, { buffer, rate, style });
            return { buffer };
          }, error => ({ error }));
        return { job, rate, style, ready };
      }
      function prepareNext() {
        if (!signal.aborted && queue.length && !prepared) prepared = prepare(queue[0]);
      }
      while (queue.length && !signal.aborted) {
        const job = activeJob = queue.shift();
        if (job.cancelled) { prepared = undefined; continue; }
        readStatus('Preparando voz…');
        const result = await (prepared?.job === job ? prepared : prepare(job)).ready;
        prepared = undefined;
        if (signal.aborted) break;
        if (job.cancelled) continue;
        if (result.error) throw result.error;
        const source = audio.createBufferSource();
        source.buffer = result.buffer;
        const volume = audio.createGain();
        const listen = audio.createGain();
        current = { source, volume, monitor: listen, private: job.private, prepareNext, job };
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
      activeJob = run = undefined;
      if (queue.length && signal.aborted) void playQueue();
      else {
        queue.length = 0;
        stop.disabled = true;
      }
    }
  }

  function enqueue(value, privatePlayback = false, automatic = false) {
    if (!available) { readStatus('La voz local no está disponible.'); return; }
    const message = value.trim();
    if (!message) return;
    if (queue.length >= maxQueue) { readStatus('La cola está llena.'); return; }
    // A second preview can be requested while the first voice is still loading.
    const job = { text: message, private: privatePlayback, automatic, style: settings.style, rate: settings.rate };
    queue.push(job);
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
  function stopAutomatic() {
    auto.checked = all.checked = false;
    quick.value = 'off';
    for (let i = queue.length - 1; i >= 0; i--) {
      if (queue[i].automatic) queue.splice(i, 1)[0].cancelled = true;
    }
    if (activeJob?.automatic) {
      activeJob.cancelled = true;
      current?.source.stop();
    }
  }
  function mode(value) {
    stopAutomatic();
    if (!available) return;
    auto.checked = value === 'fixed';
    all.checked = value === 'all';
    quick.value = value;
  }
  auto.onchange = () => mode(auto.checked ? 'fixed' : 'off');
  all.onchange = () => mode(all.checked ? 'all' : 'off');
  quick.onchange = () => mode(quick.value);
  document.querySelector('#quick-silence').onclick = () => { stopAutomatic(); stop.click(); };
  stop.addEventListener('click', () => {
    stopAutomatic();
    queue.length = 0;
    run?.abort();
    current?.source.stop();
    lastEnded = -Infinity;
    readStatus('Cola detenida.');
  });

  function renderMessages() {
    const newest = recent.slice().reverse();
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
      copy.textContent = `${message.name} · ${message.type} — ${message.message}`;
      const button = document.createElement('button');
      button.type = 'button';
      const { blocked, phrase } = chatSpeech(message.message);
      const note = document.createElement('small');
      note.textContent = blocked ? 'Filtrado para voz' : phrase ? 'Frase aprobada' :
        all.checked && filteredSpeech(message.message) ? 'Apto para voz' : 'Lectura manual';
      copy.append(note);
      button.textContent = blocked ? 'Filtrado' : 'Leer al aire';
      button.disabled = blocked || !available;
      if (blocked) button.title = 'Posible lenguaje ofensivo, datos privados o texto demasiado largo.';
      else button.addEventListener('click', () => enqueue(message.message));
      row.append(copy, button);
      messages.prepend(row);
      rows.set(message, row);
    }
    panel.querySelector('#tts-empty').hidden = newest.length > 0;
  }

  void request('tts').then(info => {
    available = !!(info.available || info.classic || info.clara);
    voice.querySelector('[value=classic]').disabled = !info.classic;
    voice.querySelector('[value=clara]').disabled = !info.clara;
    voice.querySelector('[value=ald]').disabled = !info.available;
    const enabled = [...voice.options].filter(option => !option.disabled);
    if (available && !enabled.some(option => option.value === settings.style)) settings.style = enabled[0].value;
    voice.value = settings.style;
    voice.disabled = !available;
    auto.disabled = all.disabled = quick.disabled = !available;
    for (const button of panel.querySelectorAll('button[type="submit"]')) button.disabled = !available;
    for (const [message, row] of rows) row.querySelector('button').disabled = !available || chatSpeech(message.message).blocked;
    readStatus(available ? 'Listo para leer.' : 'Falta la voz local de Broadcast. Ejecuta Install TTS.ps1.');
  }).catch(() => readStatus('No se pudo comprobar la voz local.'));

  return {
    stopAutomatic,
    announce(text) {
      if (!available || queue.length >= maxQueue) return false;
      enqueue(text);
      return true;
    },
    receive(item) {
      if (available && all.checked) {
        const text = filteredSpeech(item.message);
        if (text) enqueue(text, false, 'all');
        return;
      }
      if (!available || !auto.checked || run || queue.length) return;
      const now = performance.now();
      if (now - lastAutomatic < 8000) return;
      const { phrase } = chatSpeech(item.message);
      if (!phrase) return;
      lastAutomatic = now;
      enqueue(phrase, false, 'fixed');
    },
    setMessages(items) {
      recent = items.slice(-30);
      renderMessages();
    },
    serialize: () => ({ ...settings }),
    restore(saved) {
      const option = ['ald','clara'].includes(saved?.style) ? saved.style : 'classic';
      if (!voice.querySelector('[value=' + option + ']').disabled) settings.style = option;
      voice.value = settings.style;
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
