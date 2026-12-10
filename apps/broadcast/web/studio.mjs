const $ = selector => document.querySelector(selector);
const token = $('meta[name="masterrec-token"]').content;
const layouts = new Map();
const sources = [];
const appButtons = document.querySelectorAll('[data-launch]');
const captureNames = { screen: 'Pantalla o ventana', avatar: 'Avatar Capture', broll: 'Salida B-roll' };
const mimeType = 'video/webm;codecs=vp8,opus';
let selected;
let audio;
let mix;
let microphone;
let engineReady = false;
let changingOutputs = false;

async function request(path, method = 'GET', body) {
  const headers = { 'x-masterrec-token': token };
  if (body !== undefined && !(body instanceof Blob)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const response = await fetch(`/api/${path}`, { method, headers, body, signal: AbortSignal.timeout(20000) });
  if (response.status === 204) return;
  const result = await response.json();
  if (!response.ok) throw new Error(result.message);
  return result;
}

function feedback(message, error = false) {
  $('#feedback').textContent = message;
  $('#feedback').dataset.error = error;
}

for (const button of appButtons) {
  button.addEventListener('click', async () => {
    const status = $('#app-status');
    status.textContent = `${button.textContent.replace('Abrir', 'Abriendo')}…`;
    status.dataset.error = 'false';
    button.disabled = true;
    try {
      const result = await request(`apps/${button.dataset.launch}/open`, 'POST');
      status.textContent = result.message;
      status.dataset.error = 'false';
    } catch (error) {
      status.textContent = error.message;
      status.dataset.error = 'true';
    } finally {
      button.disabled = false;
    }
  });
}

function updateStart() {
  $('#start').disabled = !engineReady || changingOutputs || sources.length === 0 ||
    ![...layouts.values()].some(layout => !layout.session && layout.mode.value !== 'off');
}

function outputStatus(layout, label, state = '') {
  const element = layout.element.querySelector('.output-status');
  element.textContent = label;
  element.dataset.state = state;
}

for (const [format, title, ratio] of [['horizontal', 'Horizontal', '16:9'], ['vertical', 'Vertical', '9:16']]) {
  const element = $('#preview-template').content.firstElementChild.cloneNode(true);
  element.dataset.format = format;
  element.querySelector('h2').textContent = title;
  element.querySelector('.ratio').textContent = ratio;
  const canvas = element.querySelector('canvas');
  const layout = { format, title, element, canvas, context: canvas.getContext('2d', { alpha: false }) };
  for (const input of element.querySelectorAll('[data-field]')) layout[input.dataset.field] = input;
  layout.mode.value = format === 'horizontal' ? 'record' : 'off';
  layout.mode.addEventListener('change', () => {
    element.querySelector('.destination').hidden = !['stream', 'both'].includes(layout.mode.value);
    updateStart();
  });
  function resize() {
    const shortSide = Number(layout.quality.value);
    const longSide = shortSide === 720 ? 1280 : 1920;
    canvas.width = format === 'horizontal' ? longSide : shortSide;
    canvas.height = format === 'horizontal' ? shortSide : longSide;
  }
  layout.quality.addEventListener('change', resize);
  resize();
  layout.stop = element.querySelector('.stop');
  layout.stop.addEventListener('click', () => void endOutput(layout));
  layouts.set(format, layout);
  $('.previews').append(element);

  let drag;
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * 100 / bounds.width;
    const y = (event.clientY - bounds.top) * 100 / bounds.height;
    const source = sources.findLast(item => {
      const box = item.boxes[format];
      return box.visible && x >= box.x && y >= box.y && x <= box.x + box.w && y <= box.y + box.h;
    });
    if (!source) return;
    selected = source;
    $('#edit-format').value = format;
    const box = source.boxes[format];
    drag = { box, x: x - box.x, y: y - box.y };
    canvas.setPointerCapture(event.pointerId);
    renderSources();
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag) return;
    const bounds = canvas.getBoundingClientRect();
    drag.box.x = clamp(Math.round((event.clientX - bounds.left) * 100 / bounds.width - drag.x), 0, 100 - drag.box.w);
    drag.box.y = clamp(Math.round((event.clientY - bounds.top) * 100 / bounds.height - drag.y), 0, 100 - drag.box.h);
    renderLayer();
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
}

function ensureAudio() {
  if (!audio) {
    audio = new AudioContext();
    mix = audio.createMediaStreamDestination();
  }
  return audio.resume();
}

function connectAudio(source, stream) {
  source.audio = audio.createMediaStreamSource(stream);
  source.volume = audio.createGain();
  source.volume.gain.value = 0;
  source.audio.connect(source.volume).connect(mix);
}

function addSource(source) {
  const box = source.text !== undefined ? { x: 7, y: 79, w: 86, h: 14 } :
    sources.length === 0 ? { x: 0, y: 0, w: 100, h: 100 } : { x: 59, y: 58, w: 36, h: 36 };
  source.boxes = Object.fromEntries([...layouts.keys()].map(key => [key, { ...box, visible: true, fit: 'contain' }]));
  sources.push(source);
  selected = source;
  renderSources();
}

async function capture(kind) {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: { ideal: 30, max: 30 } }, audio: true,
    selfBrowserSurface: 'exclude', systemAudio: 'include', surfaceSwitching: 'exclude'
  });
  try {
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();
    const source = { name: captureNames[kind], media: video, stream };
    if (stream.getAudioTracks().length) {
      await ensureAudio();
      connectAudio(source, stream);
    }
    addSource(source);
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      removeSource(source);
      feedback(`Se cerró la captura de ${source.name}.`);
    }, { once: true });
    feedback(source.volume ? 'Fuente añadida. Activa su audio en Fuentes si quieres usarlo.' : 'Fuente añadida sin pista de audio.');
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    throw error;
  }
}

for (const button of document.querySelectorAll('[data-add]')) {
  button.addEventListener('click', async () => {
    const kind = button.dataset.add;
    if (kind === 'media') return $('#media').click();
    if (kind === 'text') return addSource({ name: 'Texto', text: 'Título en pantalla' });
    try {
      await capture(kind);
    } catch (error) {
      feedback(error.name === 'NotAllowedError' ? 'El selector se cerró sin compartir una fuente.' : `No se pudo capturar la fuente: ${error.message}`, true);
    }
  });
}

$('#media').addEventListener('change', async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  const image = file.type.startsWith('image/');
  const media = document.createElement(image ? 'img' : 'video');
  const url = URL.createObjectURL(file);
  media.src = url;
  try {
    if (image) await media.decode();
    else {
      await ensureAudio();
      media.loop = true;
      media.playsInline = true;
    }
    const source = { name: file.name, media, url };
    if (!image) {
      source.audio = audio.createMediaElementSource(media);
      source.volume = audio.createGain();
      source.volume.gain.value = 0;
      source.audio.connect(source.volume).connect(mix);
      await media.play();
    }
    addSource(source);
    feedback('Archivo añadido.');
  } catch (error) {
    URL.revokeObjectURL(url);
    feedback(`No se pudo abrir el archivo: ${error.message}`, true);
  }
});

function setMic(active) {
  const button = $('#mic');
  button.setAttribute('aria-pressed', active);
  button.textContent = active ? 'Silenciar micrófono' : 'Activar micrófono';
}

$('#mic').addEventListener('click', async () => {
  if (microphone) {
    microphone.stream.getTracks().forEach(track => track.stop());
    microphone.audio.disconnect();
    microphone.volume.disconnect();
    microphone = null;
    setMic(false);
    return;
  }
  const button = $('#mic');
  button.disabled = true;
  let stream;
  try {
    await ensureAudio();
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const input = { stream };
    connectAudio(input, stream);
    input.volume.gain.value = 1;
    microphone = input;
    setMic(true);
    stream.getAudioTracks()[0].addEventListener('ended', () => {
      input.audio.disconnect();
      input.volume.disconnect();
      if (microphone === input) microphone = null;
      setMic(Boolean(microphone));
    }, { once: true });
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    feedback(`No se pudo activar el micrófono: ${error.message}`, true);
  } finally {
    button.disabled = false;
  }
});

function removeSource(source) {
  const index = sources.indexOf(source);
  if (index < 0) return;
  sources.splice(index, 1);
  source.stream?.getTracks().forEach(track => track.stop());
  source.audio?.disconnect();
  source.volume?.disconnect();
  if (source.media instanceof HTMLVideoElement) source.media.pause();
  if (source.url) URL.revokeObjectURL(source.url);
  if (selected === source) selected = sources.at(-1);
  renderSources();
}

function renderSources() {
  $('#sources').replaceChildren(...[...sources].reverse().map(source => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'source';
    button.textContent = source.name;
    button.setAttribute('aria-pressed', source === selected);
    button.addEventListener('click', () => { selected = source; renderSources(); });
    return button;
  }));
  renderLayer();
  updateStart();
}

const selectedBox = () => selected?.boxes[$('#edit-format').value];
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
const geometry = document.querySelectorAll('[data-geometry]');

function renderLayer() {
  $('#layer').hidden = !selected;
  if (!selected) return;
  const box = selectedBox();
  for (const input of geometry) input.value = box[input.dataset.geometry];
  $('#layer-visible').checked = box.visible;
  $('#fit').value = box.fit;
  $('#text-label').hidden = selected.text === undefined;
  $('#text-value').value = selected.text ?? '';
  $('#audio-label').hidden = !selected.volume;
  $('#layer-audio').checked = selected.volume?.gain.value > 0;
  $('#raise').disabled = selected === sources.at(-1);
}

$('#layer').addEventListener('submit', event => event.preventDefault());
$('#edit-format').addEventListener('change', renderLayer);
for (const input of geometry) input.addEventListener('change', () => {
  const box = selectedBox();
  const { geometry: key } = input.dataset;
  if (input.value.length && Number.isFinite(input.valueAsNumber)) box[key] = clamp(input.valueAsNumber, Number(input.min), 100);
  box.x = clamp(box.x, 0, 100 - box.w);
  box.y = clamp(box.y, 0, 100 - box.h);
  renderLayer();
});
$('#layer-visible').addEventListener('change', event => { selectedBox().visible = event.target.checked; });
$('#fit').addEventListener('change', event => { selectedBox().fit = event.target.value; });
$('#text-value').addEventListener('input', event => { selected.text = event.target.value; });
$('#layer-audio').addEventListener('change', event => { selected.volume.gain.value = event.target.checked ? 1 : 0; });
$('#remove').addEventListener('click', () => removeSource(selected));
$('#raise').addEventListener('click', () => {
  const index = sources.indexOf(selected);
  if (index >= 0 && index + 1 < sources.length) {
    sources.splice(index, 1);
    sources.splice(index + 1, 0, selected);
    renderSources();
  }
});

function draw(layout) {
  const { canvas, context, format } = layout;
  context.fillStyle = '#0b1010';
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (const source of sources) {
    const box = source.boxes[format];
    if (!box.visible) continue;
    const x = box.x * canvas.width / 100;
    const y = box.y * canvas.height / 100;
    const w = box.w * canvas.width / 100;
    const h = box.h * canvas.height / 100;
    if (source.text !== undefined) {
      context.fillStyle = '#173e33';
      context.fillRect(x, y, w, h);
      context.font = `700 ${Math.min(h * .42, w / 12)}px system-ui`;
      context.fillStyle = '#f2fff8';
      context.textBaseline = 'middle';
      context.fillText(source.text, x + w * .04, y + h / 2, w * .92);
      continue;
    }
    const media = source.media;
    const width = media.videoWidth || media.naturalWidth;
    const height = media.videoHeight || media.naturalHeight;
    if (!(width && height) || (media instanceof HTMLVideoElement && media.readyState < 2)) continue;
    const scale = (box.fit === 'cover' ? Math.max : Math.min)(w / width, h / height);
    context.save();
    context.beginPath();
    context.rect(x, y, w, h);
    context.clip();
    context.drawImage(media, x + (w - width * scale) / 2, y + (h - height * scale) / 2, width * scale, height * scale);
    context.restore();
  }
}

// Keep producing compositor frames while focus is on a game or another capture window.
setInterval(() => layouts.forEach(draw), 1000 / 30);

async function beginOutput(layout) {
  let stream;
  let recorder;
  let output;
  const mode = layout.mode.value;
  const target = ['stream', 'both'].includes(mode) ? layout.target.value.trim() : null;
  if (target === '') throw new Error('Agrega el destino RTMP o RTMPS.');
  if (!sources.some(source => source.boxes[layout.format].visible)) throw new Error('Agrega una fuente visible.');
  try {
    draw(layout);
    stream = layout.canvas.captureStream(30);
    stream.addTrack(mix.stream.getAudioTracks()[0].clone());
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: layout.quality.value === '1080' ? 7_000_000 : 4_000_000 });
    output = await request('output', 'POST', { format: layout.format, quality: Number(layout.quality.value), record: ['record', 'both'].includes(mode), target });
    if (target) layout.target.value = '';
    const session = { ...output, recorder, stream, queued: 0, sequence: 0, sending: Promise.resolve() };
    layout.session = session;
    session.stopped = new Promise(done => recorder.addEventListener('stop', done, { once: true }));
    recorder.addEventListener('dataavailable', ({ data }) => {
      if (!data.size || session.error) return;
      session.queued += data.size;
      if (session.queued > 24 * 1024 * 1024) {
        session.error = 'La salida dejó de aceptar video a tiempo.';
        void endOutput(layout);
        return;
      }
      session.sending = session.sending.then(async () => {
        if (!session.error) await request(`output/${session.id}/chunk?seq=${session.sequence++}`, 'POST', data);
      }).catch(error => {
        session.error = error.message;
        void endOutput(layout);
      }).finally(() => { session.queued -= data.size; });
    });
    recorder.addEventListener('error', event => {
      session.error = event.error?.message || 'Falló la captura de la composición.';
      void endOutput(layout);
    });
    recorder.start(750);
    for (const input of [layout.mode, layout.quality, layout.target]) input.disabled = true;
    layout.stop.hidden = false;
    outputStatus(layout, 'Iniciando…');
  } catch (error) {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    stream?.getTracks().forEach(track => track.stop());
    if (output) await request(`output/${output.id}/stop`, 'POST').catch(() => {});
    layout.session = null;
    throw error;
  }
}

async function endOutput(layout) {
  const session = layout.session;
  if (!session || session.stopping) return;
  session.stopping = true;
  layout.stop.disabled = true;
  outputStatus(layout, 'Finalizando…');
  try {
    if (session.recorder.state !== 'inactive') session.recorder.stop();
    await session.stopped;
    await session.sending;
    const result = await request(`output/${session.id}/stop`, 'POST');
    if (session.error || result.state !== 'finished') throw new Error(session.error || result.message || 'Salida interrumpida.');
    outputStatus(layout, result.file ? `Guardado: ${result.file}` : 'Transmisión finalizada.');
  } catch (error) {
    outputStatus(layout, error.message, 'failed');
  } finally {
    session.stream.getTracks().forEach(track => track.stop());
    layout.session = null;
    layout.stop.hidden = true;
    layout.stop.disabled = false;
    for (const input of [layout.mode, layout.quality, layout.target]) input.disabled = false;
    updateStart();
  }
}

$('#start').addEventListener('click', async () => {
  if (changingOutputs) return;
  changingOutputs = true;
  updateStart();
  feedback('');
  try {
    await ensureAudio();
    for (const layout of layouts.values()) {
      if (layout.session || layout.mode.value === 'off') continue;
      try { await beginOutput(layout); }
      catch (error) { outputStatus(layout, error.message, 'failed'); }
    }
  } catch (error) {
    feedback(error.message, true);
  } finally {
    changingOutputs = false;
    updateStart();
  }
});

setInterval(() => {
  for (const layout of layouts.values()) {
    const session = layout.session;
    if (!session || session.stopping || session.polling) continue;
    session.polling = true;
    void request(`output/${session.id}`).then(result => {
      if (layout.session !== session || session.stopping) return;
      if (result.state === 'active') {
        outputStatus(layout, { record: 'Grabando', stream: 'Transmitiendo', both: 'Grabando y transmitiendo' }[layout.mode.value], 'active');
      } else if (result.state === 'failed') {
        session.error = result.message;
        void endOutput(layout);
      }
    }).catch(() => {}).finally(() => { session.polling = false; });
  }
}, 1800);

window.addEventListener('beforeunload', event => {
  if ([...layouts.values()].some(layout => layout.session)) event.preventDefault();
});

try {
  const info = await request('info');
  for (const button of appButtons) button.disabled = !info.canLaunchApps;
  const appStatus = $('#app-status');
  appStatus.textContent = info.canLaunchApps ? '' : info.canLaunchApps === false ?
    'Estos accesos requieren Windows.' : 'Broadcast sigue usando un servidor anterior. Cierra la consola de Broadcast y vuelve a abrir Start Broadcast.cmd.';
  $('#recordings').textContent = `Grabaciones: ${info.recordings}`;
  engineReady = info.available && typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mimeType);
  $('#engine').textContent = !info.available ? 'FFmpeg no disponible' : engineReady ? 'FFmpeg listo' : 'Abre Broadcast en Chrome o Edge';
} catch (error) {
  $('#engine').textContent = 'Servidor no disponible';
  $('#app-status').textContent = 'No pude comprobar los accesos. Recarga Broadcast para restablecer la sesión.';
  feedback(error.message, true);
}
updateStart();
