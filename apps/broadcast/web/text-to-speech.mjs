import { audioWave } from './audio-wave.mjs';
import { chatSpeech, phrases, filteredSpeech, socialSpeech } from './chat-policy.mjs';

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
  const alerts = {follow:panel.querySelector('#tts-follow'), join:panel.querySelector('#tts-join')};
  const names = panel.querySelector('#tts-names');
  const lastAlert = {follow:-Infinity, join:-Infinity};
  const announced = new Map();
  auto.checked = all.checked = false;
  quick.value = 'off';
  panel.querySelector('#tts-policy').textContent = 'Solo frases exactas, sin nombres, cada 8 s como máximo. Revisa las demás antes de leerlas. Frases aprobadas · ' + phrases.join(', ') + '.';
  let lastAutomatic = -Infinity;
  let activeJob;
  // At most one decoded buffer per fixed phrase, never viewer-provided text.
  const phraseAudio = new Map();
  const queue = [];
  const rows = new Map();
  const settings = { style: 'classic', rate: 1, pause: .5, volume: 65, monitor: true };
  names.onchange = () => {
    settings.names = names.checked;
    if (!names.checked) cancelAlerts();
    save();
  };
  function cancelAlerts(kind) {
    const matches = job => job && (kind ? job.automatic === kind : Object.hasOwn(alerts,job.automatic));
    for (let i=queue.length-1;i>=0;i--) {
      if (matches(queue[i])) queue.splice(i,1)[0].cancelled = true;
    }
    if (matches(activeJob)) {
      activeJob.cancelled = true;
      current?.source.stop();
    }
  }
  for (const [kind,input] of Object.entries(alerts)) {
    input.onchange = () => {
      settings[kind] = input.checked;
      if (!input.checked) cancelAlerts(kind);
      save();
    };
  }
  const timing = panel.querySelector('#tts-timing');
  let skipped = 0, failed = 0, latency;
  function reportVoice() {
    const label = [latency && 'Recepción a voz · ' + latency + ' s', skipped && 'Omitidos por atraso · ' + skipped,
      failed && 'Errores de voz · ' + failed].filter(Boolean).join(' · ');
    if (timing.textContent !== label) timing.textContent = label;
  }
  function warm() {
    if (available) void request('tts/prepare','POST',{style:settings.style}).catch(()=>{});
  }
  document.querySelector('#live-pair').addEventListener('click',warm);
  document.querySelector('#kick-pair').addEventListener('click',warm);
  panel.addEventListener('toggle',()=>{ if (panel.open) warm(); });
  voice.onchange = () => {
    settings.style = voice.value;
    warm();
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
      let prepared, lastError;
      function prepare(job) {
        const { rate, style } = job;
        const cached = job.automatic === 'fixed' && phraseAudio.get(job.text);
        if (cached?.rate === rate && cached.style === style) return { job, rate, style, ready: Promise.resolve(cached) };
        const generate = () => request('tts', 'POST', { text: job.text, rate, style }, signal);
        const ready = generate().catch(async error => {
          if (error.status !== 409 || signal.aborted) throw error;
          await new Promise(resolve => setTimeout(resolve, 150));
          if (job.cancelled || signal.aborted) throw error;
          return generate();
        })
          .then(bytes => audio.decodeAudioData(bytes))
          .then(buffer => {
            if (job.automatic === 'fixed' && !job.cancelled && !signal.aborted) phraseAudio.set(job.text, { buffer, rate, style });
            return { buffer };
          }, error => ({ error }));
        return { job, rate, style, ready };
      }
      function prepareNext() {
        // Free chat can be superseded during playback. Avoid synthesizing discarded rows.
        if (!signal.aborted && queue.length && !prepared && queue[0].automatic !== 'all') prepared = prepare(queue[0]);
      }
      while (queue.length && !signal.aborted) {
        const job = activeJob = queue.shift();
        // Finish an already requested preview before reordering. The server owns one voice.
        if (prepared && prepared.job !== job) {
          await prepared.ready;
          prepared = undefined;
        }
        if (signal.aborted || job.cancelled) continue;
        readStatus('Preparando voz…');
        const result = await (prepared?.job === job ? prepared : prepare(job)).ready;
        prepared = undefined;
        if (signal.aborted) break;
        if (job.cancelled) continue;
        if (result.error) {
          failed++;
          reportVoice();
          lastError = result.error.message;
          readStatus(lastError);
          continue;
        }
        lastError = undefined;
        const wait = Math.max(0, lastEnded + settings.pause * 1000 - performance.now());
        const age = performance.now() + wait - job.received;
        if ((job.automatic === 'all' && age > 10000 && queue.length && settings.pause < 10) ||
            (Object.hasOwn(alerts,job.automatic) && age > 10000)) {
          skipped++;
          reportVoice();
          continue;
        }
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
        const ended = new Promise(done => source.addEventListener('ended', done, { once: true }));
        const playing = job.private ? 'Escuchando en privado…' : 'Leyendo al aire…';
        readStatus(wait > 0 ? 'En pausa entre mensajes…' : playing);
        source.start(audio.currentTime + wait / 1000);
        if (job.automatic) {
          latency = ((performance.now() + wait - job.received) / 1000).toFixed(2);
          reportVoice();
        }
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
      readStatus(signal.aborted ? 'Cola detenida.' : lastError || 'Listo para leer.');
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

  function enqueue(value, privatePlayback = false, automatic = false, rehearsal = false) {
    if (!available) { readStatus('La voz local no está disponible.'); return; }
    const message = value.trim();
    if (!message) return;
    if (queue.length >= maxQueue || (automatic && queue.filter(j=>j.automatic).length >= 3)) {
      const alertIndex = queue.findIndex(j=>Object.hasOwn(alerts,j.automatic));
      const oldest = alertIndex >= 0 ? alertIndex : queue.findIndex(j=>j.automatic);
      if (oldest < 0 && !automatic) { readStatus('La cola está llena.'); return; }
      skipped++;
      reportVoice();
      if (oldest < 0) return;
      queue.splice(oldest,1)[0].cancelled = true;
    }
    // A second preview can be requested while the first voice is still loading.
    const job = { text: message, private: privatePlayback, automatic, rehearsal, style: settings.style, rate: settings.rate };
    job.received = performance.now();
    const firstAutomatic = queue.findIndex(j=>j.automatic);
    if (!automatic && firstAutomatic >= 0) queue.splice(firstAutomatic,0,job);
    else if (automatic === 'all') {
      const alertIndex = queue.findIndex(j=>Object.hasOwn(alerts,j.automatic));
      queue.splice(alertIndex < 0 ? queue.length : alertIndex,0,job);
    }
    else queue.push(job);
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
    if (value !== 'off') {
      warm();
      void getAudio().catch(error => readStatus(error.message));
    }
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
    names.disabled = auto.disabled = all.disabled = quick.disabled = !available;
    for (const input of Object.values(alerts)) input.disabled = !available;
    for (const button of panel.querySelectorAll('button[type="submit"]')) button.disabled = !available;
    for (const [message, row] of rows) row.querySelector('button').disabled = !available || chatSpeech(message.message).blocked;
    readStatus(available ? 'Listo para leer.' : 'Falta la voz local de Broadcast. Ejecuta Install TTS.ps1.');
  }).catch(() => readStatus('No se pudo comprobar la voz local.'));

  return {
    stopAutomatic,
    rehearse() {
      if (!available || run || queue.length) return false;
      enqueue('Prueba local de sonido. Uno, dos, tres.', true, false, true);
      return true;
    },
    stopRehearsal() {
      if (activeJob?.rehearsal) { activeJob.cancelled=true; current?.source.stop(); }
      for (let i=queue.length-1;i>=0;i--) if (queue[i].rehearsal) queue.splice(i,1);
    },
    announce(text) {
      if (!available || queue.length >= maxQueue) return false;
      enqueue(text);
      return true;
    },
    social(item) {
      const kind = item.follower ? 'follow' : 'join';
      if (!available || (!auto.checked && !all.checked) || !alerts[kind].checked) return;
      const now = performance.now();
      if (now - lastAlert[kind] < (kind === 'follow' ? 5000 : 20000)) return;
      // Never evict a comment for an announcement. Skip greetings during a backlog.
      if (queue.length >= (kind === 'join' ? 1 : 3)) return;
      const line = socialSpeech(item, all.checked && names.checked);
      if (!line) return;
      const key = kind + ':' + item.name.normalize('NFKC').trim().toLowerCase();
      if (now - announced.get(key) < 120000) return;
      if (announced.size >= 64) announced.delete(announced.keys().next().value);
      announced.set(key,now);
      lastAlert[kind] = now;
      enqueue(line,false,kind);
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
      for (const [kind,input] of Object.entries(alerts)) input.checked = settings[kind] = saved?.[kind] === true;
      names.checked = settings.names = saved?.names === true;
      settings.monitor = saved?.monitor !== false;
      updatePlayback();
    }
  };
}
