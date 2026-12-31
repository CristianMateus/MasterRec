import { trackPeak } from './audio-peaks.mjs';
import { audioWave } from './audio-wave.mjs';
import { chatSpeech, phrases, filteredSpeech, socialSpeech } from './chat-policy.mjs';
import { chatVoiceLimits, createAutomaticChatSpeech, readChatVoiceLimits } from './automatic-chat-speech.mjs';

const maxQueue = 12;
const skippedChat = Symbol();

export function createTextToSpeech({ request, getAudio, save, onSpoken }) {
  const panel = document.querySelector('#tts');
  const form = panel.querySelector('form');
  const text = panel.querySelector('textarea');
  const messages = panel.querySelector('#tts-messages');
  const status = document.querySelector('#tts-status');
  const stop = document.querySelector('#quick-silence');
  const monitor = panel.querySelector('#tts-monitor');
  const voice = panel.querySelector('#tts-voice');
  const quick = document.querySelector('#quick-voice');
  const pause = document.querySelector('[data-voice-pause]');
  const alerts = {follow:panel.querySelector('#tts-follow'), join:panel.querySelector('#tts-join'),
    gift:panel.querySelector('#tts-gift')};
  const names = panel.querySelector('#tts-names');
  const lastAlert = {follow:-Infinity, join:-Infinity};
  const announced = new Map();
  quick.value = 'off';
  const prompt = document.querySelector('#live-tts-prompt');
  const enable = document.querySelector('#live-tts-enable');
  const skip = document.querySelector('#live-tts-skip');
  skip.onclick = () => prompt.close();
  enable.onclick = () => {
    if (!prompt.open || !available) return;
    prompt.close();
    settings.monitor = true;
    updatePlayback();
    mode('all');
    panel.open = true;
    quick.focus({ preventScroll: true });
    quick.scrollIntoView({ block: 'center' });
  };
  function explainMode() {
    document.querySelector('#quick-voice-hint').textContent = {
      fixed: 'Solo frases de la lista, como «Hola» o «Gracias». Máximo una cada 8 s. Para el resto del chat elige «Todos los aptos».',
      off: 'Lectura automática apagada. Puedes leer mensajes manualmente.',
      all: 'Se leen los mensajes aptos dentro de los límites de voz automática.'
    }[quick.value];
  }
  explainMode();
  panel.querySelector('#tts-policy').textContent = 'Solo frases exactas, sin nombres, cada 8 s como máximo. Revisa las demás antes de leerlas. Frases aprobadas · ' + phrases.join(', ') + '.';
  let lastAutomatic = -Infinity;
  let activeJob;
  // At most one decoded buffer per fixed phrase, never viewer-provided text.
  const phraseAudio = new Map();
  const queue = [];
  const rows = new Map();
  const automaticSpeech = createAutomaticChatSpeech();
  const limitInputs = panel.querySelectorAll('[data-tts-limit]');
  const settings = { style: 'classic', rate: 1, pause: 2, volume: 65, monitor: true, chatLimits: readChatVoiceLimits() };
  for (const input of limitInputs) {
    const key = input.dataset.ttsLimit;
    const { min, max } = chatVoiceLimits[key];
    input.min = min;
    input.max = max;
    input.value = settings.chatLimits[key];
    input.onchange = () => {
      const value = input.valueAsNumber;
      if (!Number.isInteger(value) || !input.validity.valid) {
        input.value = settings.chatLimits[key];
        return;
      }
      settings.chatLimits[key] = value;
      pruneChatQueue(performance.now());
      save();
    };
  }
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
  let skipped = 0, limited = 0, failed = 0, latency;
  function reportVoice() {
    const label = [latency && 'Recepción a voz · ' + latency + ' s', skipped && 'Omitidos por atraso · ' + skipped,
      limited && 'Omitidos por límite · ' + limited,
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
  const ranges = { rate: [0.65, 1.5], pause: [2, 20], volume: [0, 100] };
  let available = false;
  let run;
  let current;
  panel.querySelector('[data-tts-setting="volume"]').before(audioWave(() => current?.volume));
  let lastEnded = -Infinity;
  let lastAudioEnd = -Infinity;
  let recent = [];

  const expired = (job, at) => job.chat && at - job.received >= settings.chatLimits.maxAge * 1000;
  function pruneChatQueue(now) {
    let waiting = 0, removed = 0;
    for (let index = 0; index < queue.length;) {
      const job = queue[index];
      if (!job.chat || (!expired(job, now) && waiting < settings.chatLimits.queue)) {
        if (job.chat) waiting++;
        index++;
        continue;
      }
      queue.splice(index, 1);
      removed++;
    }
    if (removed) {
      skipped += removed;
      reportVoice();
    }
    return waiting;
  }

  function updatePlayback() {
    monitor.checked = settings.monitor;
    if (!current) return;
    current.volume.gain.value = settings.volume / 100;
    current.monitor.gain.value = settings.monitor || current.private ? 1 : 0;
  }

  pause.oninput = () => {
    if (!Number.isFinite(pause.valueAsNumber) || !pause.validity.valid) return;
    settings.pause = pause.valueAsNumber;
    save();
  };
  pause.onblur = () => { pause.value = settings.pause; };
  for (const input of document.querySelectorAll('[data-tts-setting]:not([data-tts-setting="pause"])')) {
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

  const quickStatus = document.querySelector('#live-voice-status');
  const quickTest = document.querySelector('#live-voice-test');
  const testVoice = document.querySelector('#quick-voice-test');
  quickTest.onclick = testVoice.onclick = () => enqueue('Prueba local de voz de MasterRec.', true);

  function readStatus(label) {
    status.textContent = label + (queue.length ? ` · ${queue.length} en cola` : '');
    if (quickStatus.textContent !== status.textContent) quickStatus.textContent = status.textContent;
    stop.setAttribute('aria-busy', String(!!run || !!queue.length));
  }

  async function voiceAudio() {
    let timer;
    try {
      return await Promise.race([
        getAudio(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Audio bloqueado. Pulsa Probar voz en privado en esta ventana.')), 2500);
        })
      ]);
    } finally { clearTimeout(timer); }
  }

  async function playQueue() {
    const controller = new AbortController();
    run = controller;
    const { signal } = controller;
    try {
      const { audio, mix } = await voiceAudio();
      let prepared, lastError;
      const pauseRemaining = () => Math.max(0, lastEnded + settings.pause * 1000 - performance.now(),
        (lastAudioEnd + settings.pause - audio.currentTime) * 1000);
      function skipChat(job, at) {
        if (!job.chat) return false;
        if (expired(job, at)) skipped++;
        else if (!automaticSpeech.mayStart(at, settings.chatLimits)) limited++;
        else return false;
        reportVoice();
        return true;
      }
      function prepare(job) {
        const { rate, style } = job;
        const cached = job.automatic === 'fixed' && phraseAudio.get(job.text);
        if (cached?.rate === rate && cached.style === style) return { job, rate, style, ready: Promise.resolve(cached) };
        const generate = () => request('tts', 'POST', { text: job.text, rate, style }, signal);
        const ready = generate().catch(async error => {
          if (error.status !== 409 || signal.aborted) throw error;
          await new Promise(resolve => setTimeout(resolve, 150));
          if (job.cancelled || signal.aborted) throw error;
          if (skipChat(job, performance.now() + pauseRemaining())) throw skippedChat;
          return generate();
        })
          .then(bytes => audio.decodeAudioData(bytes))
          .then(buffer => {
            if (job.automatic === 'fixed' && !job.cancelled && !signal.aborted) phraseAudio.set(job.text, { buffer, rate, style });
            return { buffer };
          }, error => error === skippedChat ? { skipped: true } : { error });
        return { job, rate, style, ready };
      }
      function prepareNext() {
        if (!signal.aborted && queue.length && !prepared && !queue[0].chat) prepared = prepare(queue[0]);
      }
      while (queue.length && !signal.aborted) {
        const job = activeJob = queue.shift();
        // Finish an already requested preview before reordering. The server owns one voice.
        if (prepared && prepared.job !== job) {
          await prepared.ready;
          prepared = undefined;
        }
        if (signal.aborted || job.cancelled || skipChat(job, performance.now() + pauseRemaining())) continue;
        readStatus('Preparando voz…');
        const result = await (prepared?.job === job ? prepared : prepare(job)).ready;
        prepared = undefined;
        if (signal.aborted) break;
        if (job.cancelled) continue;
        const wait = pauseRemaining();
        const start = performance.now() + wait;
        if (result.skipped || skipChat(job, start)) continue;
        if (result.error) {
          failed++;
          reportVoice();
          lastError = result.error.message;
          readStatus(lastError);
          continue;
        }
        lastError = undefined;
        if (Object.hasOwn(alerts,job.automatic) && start - job.received > 10000) {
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
        const stopPeak = job.private ? null : trackPeak(volume, 'Texto a voz');
        listen.connect(audio.destination);
        if (!job.private) volume.connect(mix);
        updatePlayback();
        const ended = new Promise(done => source.addEventListener('ended', done, { once: true }));
        const playing = job.private ? 'Escuchando en privado…' : 'Leyendo al aire…';
        readStatus(wait > 0 ? 'En pausa entre mensajes…' : playing);
        const startsAt = audio.currentTime + wait / 1000;
        source.start(startsAt);
        if (job.chat) automaticSpeech.started(start);
        if (job.comment) current.publish = () => {
          if (job.cancelled || signal.aborted || audio.currentTime < startsAt) return;
          current.publish = undefined;
          onSpoken(job.comment, job.text);
        };
        if (job.automatic) {
          latency = ((performance.now() + wait - job.received) / 1000).toFixed(2);
          reportVoice();
        }
        const started = wait > 0 ? setTimeout(() => readStatus(playing), wait) : undefined;
        prepareNext();
        await ended;
        current.publish?.();
        clearTimeout(started);
        source.disconnect();
        stopPeak?.();
        volume.disconnect();
        listen.disconnect();
        current = undefined;
        if (!signal.aborted) {
          lastEnded = performance.now();
          lastAudioEnd = audio.currentTime;
        }
      }
      readStatus(signal.aborted ? 'Cola detenida.' : lastError || 'Listo para leer.');
    } catch (error) {
      if (!signal.aborted) {
        queue.length = 0;
        failed++;
        reportVoice();
      }
      readStatus(signal.aborted ? 'Cola detenida.' : error.message);
    } finally {
      activeJob = run = undefined;
      if (queue.length && signal.aborted) void playQueue();
      else {
        queue.length = 0;
        stop.setAttribute('aria-busy', 'false');
      }
    }
  }

  function enqueue(value, privatePlayback = false, automatic = false, rehearsal = false, comment, chat) {
    if (!available) { readStatus('La voz local no está disponible.'); return; }
    const message = value.trim();
    if (!message) return;
    if (queue.length >= maxQueue || (Object.hasOwn(alerts, automatic) && queue.filter(j => Object.hasOwn(alerts, j.automatic)).length >= 3)) {
      if (chat) return;
      const chatIndex = queue.findIndex(j => j.chat);
      const alertIndex = queue.findIndex(j=>Object.hasOwn(alerts,j.automatic));
      const oldest = queue.length >= maxQueue && chatIndex >= 0 ? chatIndex : alertIndex;
      if (oldest < 0 && !automatic) { readStatus('La cola está llena.'); return; }
      skipped++;
      reportVoice();
      if (oldest < 0) return;
      queue.splice(oldest,1)[0].cancelled = true;
    }
    // A second preview can be requested while the first voice is still loading.
    const job = { text: message, private: privatePlayback, automatic, rehearsal, chat, style: settings.style, rate: settings.rate };
    if (!privatePlayback && comment) job.comment = comment;
    job.received = chat?.at ?? performance.now();
    const firstAutomatic = queue.findIndex(j=>j.automatic);
    if (!automatic && firstAutomatic >= 0) queue.splice(firstAutomatic,0,job);
    else if (Object.hasOwn(alerts, automatic)) {
      const firstChat = queue.findIndex(j => j.chat);
      queue.splice(firstChat < 0 ? queue.length : firstChat, 0, job);
    } else queue.push(job);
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
    quick.value = 'off';
    explainMode();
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
    quick.value = value;
    explainMode();
    prepareAutomatic();
  }
  function prepareAutomatic() {
    if (!available || quick.value === 'off') return;
    warm();
    void voiceAudio().catch(error => readStatus(error.message));
  }
  quick.onchange = () => mode(quick.value);
  stop.addEventListener('click', () => {
    stopAutomatic();
    queue.length = 0;
    run?.abort();
    current?.source.stop();
    lastEnded = -Infinity;
    lastAudioEnd = -Infinity;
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
        quick.value === 'all' && filteredSpeech(message.message) ? 'Apto para voz' : 'Lectura manual';
      copy.append(note);
      button.textContent = blocked ? 'Filtrado' : 'Leer al aire';
      button.disabled = blocked || !available;
      if (blocked) button.title = 'Posible lenguaje ofensivo, datos privados o texto demasiado largo.';
      else button.addEventListener('click', () => enqueue(message.message, false, false, false, message));
      row.append(copy, button);
      messages.prepend(row);
      rows.set(message, row);
    }
    panel.querySelector('#tts-empty').hidden = newest.length > 0;
  }

  function unavailable() {
    document.querySelector('#live-tts-description').textContent =
      'TikTok está conectado. La voz local no está disponible. Puedes seguir usando el chat sin voz.';
  }
  void request('tts').then(info => {
    available = !!(info.available || info.classic || info.clara);
    enable.disabled = !available;
    if (!available) unavailable();
    voice.querySelector('[value=classic]').disabled = !info.classic;
    voice.querySelector('[value=clara]').disabled = !info.clara;
    voice.querySelector('[value=ald]').disabled = !info.available;
    const enabled = [...voice.options].filter(option => !option.disabled);
    if (available && !enabled.some(option => option.value === settings.style)) settings.style = enabled[0].value;
    voice.value = settings.style;
    voice.disabled = !available;
    names.disabled = quick.disabled = quickTest.disabled = testVoice.disabled = !available;
    for (const input of Object.values(alerts)) input.disabled = !available;
    for (const button of panel.querySelectorAll('button[type="submit"]')) button.disabled = !available;
    for (const [message, row] of rows) row.querySelector('button').disabled = !available || chatSpeech(message.message).blocked;
    readStatus(available ? 'Listo para leer.' : 'Falta la voz local de Broadcast. Ejecuta Install TTS.ps1.');
  }).catch(() => { unavailable(); readStatus('No se pudo comprobar la voz local.'); });

  return {
    askToEnable() {
      stopAutomatic();
      panel.open = false;
      prompt.showModal();
    },
    disconnectChat() {
      if (prompt.open) prompt.close();
      stopAutomatic();
    },
    stopAutomatic,
    tick() { current?.publish?.(); },
    previewComment(message) {
      if (!available) return readStatus('Comprueba la voz local de Broadcast.');
      const text = filteredSpeech(message);
      if (!text) return readStatus('Comentario filtrado para voz.');
      enqueue(text, true);
    },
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
    thankGift(item, preview = false) {
      if (!available || !alerts.gift.checked || (!preview && quick.value === 'off')) return;
      if (queue.filter(job => !job.chat).length >= 3) return;
      const line = item.count > 1 ? '¡Muchas gracias por los regalos!' : '¡Muchas gracias por el regalo!';
      enqueue(line, preview, 'gift');
    },
    social(item) {
      const kind = item.follower ? 'follow' : 'join';
      if (!available || quick.value === 'off' || !alerts[kind].checked) return;
      const now = performance.now();
      if (now - lastAlert[kind] < (kind === 'follow' ? 5000 : 20000)) return;
      // Never evict a comment for an announcement. Skip greetings during a backlog.
      if (queue.filter(job => !job.chat).length >= (kind === 'join' ? 1 : 3)) return;
      const line = socialSpeech(item, quick.value === 'all' && names.checked);
      if (!line) return;
      const key = kind + ':' + item.name.normalize('NFKC').trim().toLowerCase();
      if (now - announced.get(key) < 120000) return;
      if (announced.size >= 64) announced.delete(announced.keys().next().value);
      announced.set(key,now);
      lastAlert[kind] = now;
      enqueue(line,false,kind);
    },
    receive(item) {
      const mode = quick.value;
      if (!available || mode === 'off') return;
      const now = performance.now();
      if (mode === 'fixed' && (run || queue.length || now - lastAutomatic < 8000)) return;
      if (pruneChatQueue(now) >= settings.chatLimits.queue || queue.length >= maxQueue) return;
      const candidate = automaticSpeech.candidate(item, mode, settings.chatLimits, now);
      if (!candidate || queue.some(job => job.chat && candidate.sameAuthor(job.chat))) return;
      automaticSpeech.remember(candidate);
      if (mode === 'fixed') lastAutomatic = now;
      enqueue(candidate.text, false, mode, false, item, candidate.entry);
    },
    setMessages(items) {
      recent = items.slice(-30);
      renderMessages();
    },
    serialize: () => ({ ...settings, chatLimits: { ...settings.chatLimits } }),
    restore(saved) {
      const option = ['ald','clara'].includes(saved?.style) ? saved.style : 'classic';
      if (!voice.querySelector('[value=' + option + ']').disabled) settings.style = option;
      voice.value = settings.style;
      settings.chatLimits = readChatVoiceLimits(saved?.chatLimits);
      for (const input of limitInputs) input.value = settings.chatLimits[input.dataset.ttsLimit];
      for (const input of document.querySelectorAll('[data-tts-setting]')) {
        const key = input.dataset.ttsSetting;
        const value = saved?.[key];
        const [min, max] = ranges[key];
        if (key === 'pause') settings.pause = 2;
        if (Number.isFinite(value) && value >= min && value <= max) settings[key] = value;
        input.value = settings[key];
      }
      for (const [kind,input] of Object.entries(alerts)) input.checked = settings[kind] = saved?.[kind] === true;
      names.checked = settings.names = saved?.names === true;
      settings.monitor = true;
      updatePlayback();
    }
  };
}
