import { bounded, reopenCapture } from './capture-restart.mjs';
import { plannedUpload } from './stream-rate.mjs';
import { createTicker } from './ticker.mjs';
import { drawTitle } from './titles.mjs';
import { createWheelSound } from './wheel-sound.mjs';
import { createDirection } from './direction.mjs';
import { addMedia, loadMedia, loadProject, saveProject } from './project-store.mjs';
import { createSoundboard } from './soundboard.mjs';
import { connectAvatar, createAvatarControls } from './avatar-link.mjs';
import { createStreamDestinations } from './stream-destinations.mjs';
import { createChatWidget } from './chat-widget.mjs';
import { createFollowerAlerts } from './follower-alerts.mjs';
import { createStreamTools, isStreamTool, streamToolLabel } from './stream-tools.mjs';
import { createTextToSpeech } from './text-to-speech.mjs';
import { createCameraEncoder } from './camera-frames.mjs';
import { createBackgroundMusic } from './background-music.mjs';
import { emptyCrop, nearestEdge, resetCrop, resizeBox, snapPlacement, sourcePlacement, trimByDrag, trimByValue } from './transforms.mjs';
import { drawMediaEffects } from './media-effects.mjs';

const $ = selector => document.querySelector(selector);
const token = $('meta[name="masterrec-token"]').content;
if (new URLSearchParams(location.search).get('desktop') === '1') {
  let id;
  let heartbeat;
  const ping = open => void fetch('/api/desktop', {
    method: 'POST', keepalive: true,
    headers: { 'Content-Type': 'application/json', 'x-masterrec-token': token },
    body: JSON.stringify({ id, open })
  }).catch(() => {});
  const register = () => {
    id = crypto.randomUUID();
    ping(true);
    heartbeat = setInterval(() => ping(true), 2000);
  };
  register();
  window.addEventListener('pagehide', () => { clearInterval(heartbeat); ping(false); });
  window.addEventListener('pageshow', event => { if (event.persisted) register(); });
}
const layouts = new Map();
const sources = [];
const appButtons = document.querySelectorAll('[data-launch]');
const captureNames = { screen: 'Pantalla o ventana', avatar: 'Avatar Capture', broll: 'Salida B-roll', device: 'Dispositivo de video', audioinput: 'Entrada de audio' };
const mimeType = 'video/webm;codecs=vp8,opus';
const avcCaptureMime = 'video/mp4;codecs=avc1,mp4a.40.2';
const library = new Map();
const liveSources = new Map();
const avatarControls = createAvatarControls();
const ticker = createTicker();
const restarting = new Set();
const restartMessages = new WeakMap();
const scenes = new Map();
let sceneId;
let sceneOperation;
let saveTimer;
let restored = false;
let switchingScene = false;
let cropMode = false;
let altHeld = false;
let deviceRequest;
let selected;
let audio;
let mix;
let microphone;
let microphoneEnabled = true;
let engineReady = false;
const outputButtons = document.querySelectorAll('[data-output]');
const sceneControls = ['#scenes', '#new-scene', '#copy-scene', '#rename-scene', '#open-sources'].map($);

async function request(path, method = 'GET', body, signal) {
  const headers = { 'x-masterrec-token': token };
  if (body !== undefined && !(body instanceof Blob)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const timeout = AbortSignal.timeout(20000);
  const response = await fetch(`/api/${path}`, { method, headers, body, signal: signal ? AbortSignal.any([timeout, signal]) : timeout });
  if (response.status === 204) return;
  if (response.ok && response.headers.get('content-type') === 'audio/wav') return response.arrayBuffer();
  if (response.ok && response.headers.get('content-type')?.startsWith('image/')) return response.blob();
  const result = await response.json();
  if (!response.ok) throw new Error(result.message);
  return result;
}

function feedback(message, error = false) {
  $('#feedback').textContent = message;
  $('#feedback').dataset.error = error;
}

async function refreshBroadcastLog() {
  const button = $('#broadcast-log-refresh');
  const content = $('#broadcast-log-content');
  button.disabled = true;
  try {
    const result = await request('logs');
    $('#broadcast-log-file').textContent = result.file;
    content.textContent = result.content;
    content.scrollTop = content.scrollHeight;
  } catch {
    content.textContent = 'No se pudo leer el registro local.';
  } finally {
    button.disabled = false;
  }
}

$('#broadcast-log').addEventListener('click', () => {
  $('#broadcast-log-dialog').showModal();
  void refreshBroadcastLog();
});
$('#broadcast-log-refresh').addEventListener('click', () => void refreshBroadcastLog());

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

const outputRunning = layout => Boolean(layout.starting || layout.session);
const outputStopping = layout => Boolean(layout.starting?.cancelled || layout.session?.stopping);
const cameraRunning = layout => Boolean(layout.cameraStarting || layout.cameraSession);
const verticalWindowOpen = layout => Boolean(layout.projector && !layout.projector.window.closed);
const hasProgramOutput = layout => Boolean(layout.session || layout.cameraSession || verticalWindowOpen(layout));
const outputsStarting = () => [...layouts.values()].some(layout => layout.starting || layout.cameraStarting);
const visibleVideo = layout => ordered(layout.format).some(source =>
  source.boxes[layout.format].visible && (isCanvasWidget(source.kind) || (isVisual(source) && source.media)));

function canStartOutput(layout) {
  return canStartVideo(layout) && layout.mode.value !== 'off';
}

function canStartVideo(layout) {
  return engineReady && !switchingScene && isPresent(layout.format) && visibleVideo(layout);
}

function outputAction(button) {
  const both = button.dataset.output === 'both';
  const outputs = both ? [...layouts.values()] : [layouts.get(button.dataset.output)];
  const stopping = outputs.every(outputRunning);
  const start = stopping ? [] : outputs.filter(layout => !outputRunning(layout));
  const stop = stopping ? outputs.filter(layout => !outputStopping(layout)) : [];
  const enabled = stopping ? stop.length > 0 : !outputs.some(outputStopping) && start.every(canStartOutput);
  const label = both ? 'ambas salidas' : `salida ${outputs[0].title.toLowerCase()}`;
  return { start, stop, enabled, stopping, text: `${stopping ? enabled ? 'Detener' : 'Deteniendo' : 'Iniciar'} ${label}` };
}

function updateUploadEstimate() {
  const scene = currentScene();
  if (!scene) return;
  const kbps = plannedUpload([...layouts.values()].map(layout => ({
    settings: scene.outputs[layout.format], session: layout.session
  })), streamDestinations.serialize());
  const note = $('#upload-estimate');
  note.hidden = !kbps;
  if (!kbps) return;
  const mbps = value => (Math.ceil(value / 100) / 10).toLocaleString('es');
  note.textContent = `Subida estimada de Broadcast con todos los destinos: ${mbps(kbps)} Mb/s. Con un 25 % de margen, reserva ${mbps(kbps / .75)} Mb/s. Suma aparte TikTok LIVE Studio.`;
}

function updateOutputButtons() {
  updateUploadEstimate();
  $('#follower-test').disabled = [...layouts.values()].some(layout => outputRunning(layout) || cameraRunning(layout));
  for (const button of outputButtons) {
    const { enabled, stopping, text } = outputAction(button);
    if (button.textContent !== text) button.textContent = text;
    button.toggleAttribute('data-stopping', stopping);
    button.disabled = !stopping && !enabled;
    button.setAttribute('aria-disabled', !enabled);
  }
  const vertical = layouts.get('vertical');
  if (!vertical) return;
  const active = cameraRunning(vertical);
  const stopping = vertical.cameraStarting?.cancelled || vertical.cameraSession?.stopping;
  const label = active ? 'Detener cámara virtual' : 'Activar cámara virtual';
  vertical.cameraButton.setAttribute('aria-pressed', active);
  vertical.cameraButton.setAttribute('aria-label', label);
  vertical.cameraButton.title = label;
  vertical.cameraButton.disabled = Boolean(stopping) || (!active && !canStartVideo(vertical));
}

function updateSceneControls() {
  const starting = outputsStarting();
  for (const button of document.querySelectorAll('.restart-source')) {
    button.disabled = switchingScene || button.dataset.busy === 'true';
  }
  for (const control of sceneControls) control.disabled = switchingScene || (starting && control.id !== 'open-sources');
}

function outputStatus(layout, label, state = '', camera = false) {
  const element = layout.element.querySelector(camera ? '.camera-status' : '.output-status');
  if (element.textContent !== label) element.textContent = label;
  element.dataset.state = state;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(value, max));
}

const included = (source, format) => source.boxes[format].included !== false;
const ordered = format => sources.filter(source => included(source, format)).sort((a, b) => a.boxes[format].order - b.boxes[format].order);
const defaultOutputs = () => ({ horizontal: { enabled: true, mode: 'record', quality: '720', destinations: [] },
  vertical: { enabled: true, mode: 'off', quality: '720', destinations: [] } });
const currentScene = () => scenes.get(sceneId);
const isPresent = format => currentScene()?.outputs[format].enabled ?? false;
const scopeFormats = scope => scope === 'both' ? [...layouts.keys()] : [scope];
const addFormats = () => scopeFormats($('#source-scope').value).filter(isPresent);

const streamDestinations = createStreamDestinations({ request,
  changed(updateLists = true) {
    if (updateLists && currentScene()) layouts.forEach(layout => {
      const output = currentScene().outputs[layout.format];
      streamDestinations.render(layout, output, outputRunning(layout) || !output.enabled);
    });
    queueSave();
    updateOutputButtons();
  },
  remove(id) {
    for (const scene of scenes.values()) for (const output of Object.values(scene.outputs)) {
      output.destinations = output.destinations.filter(destination => destination !== id);
    }
  }
});

function syncOutput(layout, preserveStatus = false) {
  const scene = currentScene();
  const output = scene.outputs[layout.format];
  layout.mode.value = output.mode;
  layout.quality.value = output.quality;
  layout.streamQuality.value = output.streamQuality === '720' ? '720' : '';
  layout.streamBitrate.value = output.streamBitrate ?? '';
  for (const control of [layout.streamQuality, layout.streamBitrate]) {
    control.parentElement.hidden = !['stream', 'both'].includes(output.mode);
  }
  const locked = outputRunning(layout) || !output.enabled;
  layout.mode.disabled = locked;
  layout.quality.disabled = locked;
  layout.streamQuality.disabled = locked;
  layout.streamBitrate.disabled = locked;
  layout.element.dataset.present = output.enabled || Boolean(layout.program);
  layout.element.querySelector('.config').hidden = !output.enabled;
  streamDestinations.render(layout, output, locked);
  const notice = layout.element.querySelector('.program-status');
  notice.hidden = output.enabled;
  notice.textContent = layout.program ? `En programa: ${layout.program.name}` : 'Esta escena no usa este formato.';
  if (!layout.session) {
    layout.resize();
    if (!preserveStatus) outputStatus(layout, output.enabled ? 'En espera' : 'Sin salida en esta escena');
  }
}

function holdProgram(layout, scene) {
  layout.program = { scene, name: scene.name, layers: ordered(layout.format).map(source => ({ source,
    box: structuredClone(source.boxes[layout.format]), text: source.text, level: source.level, audible: source.audible,
    monitor: source.monitor })) };
}

function refreshSceneOutputs() {
  const select = $('#edit-format');
  for (const option of select.options) option.disabled = !isPresent(option.value);
  if (!isPresent(select.value)) select.value = [...select.options].find(option => !option.disabled).value;
  layouts.forEach(syncOutput);
  applyVolume();
}

function snapshot() {
  return sources.map(({ id, name, kind, asset, text, devices, boxes, level, audible, monitor, loop }) =>
    structuredClone({ id, name, kind, asset, text, devices, boxes, level, audible, monitor, loop }));
}

const layoutHistory = new WeakMap();

function currentHistory() {
  const scene = currentScene();
  if (!scene) return;
  if (!layoutHistory.has(scene)) layoutHistory.set(scene, { undo: [], redo: [] });
  return layoutHistory.get(scene);
}

function layoutState() {
  return sources.map(({ id, name, text, boxes }) => ({ id, name, text, boxes: structuredClone(boxes) }));
}

function refreshHistory() {
  const history = currentHistory();
  const locked = switchingScene || [...layouts.values()].some(layout => layout.editingDrag);
  $('#undo-layout').disabled = locked || !history?.undo.length;
  $('#redo-layout').disabled = locked || !history?.redo.length;
}

function commitLayout(before) {
  const originals = new Map(before.map(state => [state.id, state]));
  const after = layoutState().filter(state => originals.has(state.id) &&
    JSON.stringify(originals.get(state.id)) !== JSON.stringify(state));
  if (!after.length) return;
  recordEdit({ before: after.map(state => originals.get(state.id)), after });
}

function recordEdit(entry) {
  const history = currentHistory();
  if (!history) return;
  history.undo.push(entry);
  if (history.undo.length > 40) history.undo.shift();
  history.redo.length = 0;
  refreshHistory();
  queueSave();
}

function editLayout(change) {
  const before = layoutState();
  change();
  commitLayout(before);
}

function replayLayout(redo) {
  if ((redo ? $('#redo-layout') : $('#undo-layout')).disabled) return false;
  const history = currentHistory();
  const entry = (redo ? history.redo : history.undo).pop();
  (redo ? history.undo : history.redo).push(entry);
  const value = redo ? entry.after : entry.before;
  if (entry.alertFormat) {
    streamTools.restoreAlertPosition(entry.alertFormat, value);
    refreshHistory();
    queueSave();
    return true;
  }
  const entries = new Map(value.map(state => [state.id, state]));
  for (const source of sources) {
    const state = entries.get(source.id);
    if (!state) continue;
    source.name = state.name;
    source.text = state.text;
    source.boxes = structuredClone(state.boxes);
  }
  renderSources();
  refreshHistory();
  queueSave();
  return true;
}

$('#undo-layout').addEventListener('click', () => replayLayout(false));
$('#redo-layout').addEventListener('click', () => replayLayout(true));

function saveNow() {
  if (!restored || switchingScene || !sceneId) return;
  scenes.get(sceneId).layers = snapshot();
  void saveProject({ sceneId, scenes: [...scenes.values()], sounds: soundboard.serialize(), destinations: streamDestinations.serialize(),
    direction: direction.serialize(), chat: chatWidget.serialize(), tts: tts.serialize(), microphoneEnabled })
    .catch(error => feedback(`No se pudo guardar el proyecto: ${error.message}`, true));
}

function queueSave() {
  if (!restored || switchingScene) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 180);
}

async function getAudio() {
  await ensureAudio();
  return { audio, mix };
}

const soundboard = createSoundboard({ request, getAudio, library, save: queueSave });
const tts = createTextToSpeech({ request, getAudio, save: queueSave });
const followerAlerts = createFollowerAlerts({ request });
const wheelSound = createWheelSound({ getAudio, layouts, library, monitor: () => soundboard.serialize().monitor, save: queueSave });
const streamTools = createStreamTools({ sound: wheelSound, fire: event => direction.fire(event), save: queueSave, recordEdit, configureChat: () => chatWidget.open() });
const chatWidget = createChatWidget({ request, changed: queueSave, messagesChanged: tts.setMessages, messageReceived: streamTools.vote,
  followerReceived: item => { followerAlerts.push(item); direction.fire('follower'); }, sessionChanged: followerAlerts.reset });
const backgroundMusic = createBackgroundMusic({ library, getAudio, save: queueSave });
const direction = createDirection({
  scene: currentScene, scenes, layouts, sources, ordered, visual: isVisual, edit: editLayout,
  save: queueSave, switchScene, locked: () => switchingScene || outputsStarting(),
  streamTools, soundboard, library, audio: getAudio, volume: applyVolume, paint: drawLayer,
  openSources: () => $('#open-sources').click(),
  addWheel() {
    const existing = sources.find(item => item.kind === 'wheel');
    if (!existing) {
      addSource({ kind: 'wheel', name: streamToolLabel('wheel') });
      return;
    }
    const formats = [...layouts.keys()].filter(isPresent);
    const includedFormats = formats.filter(format => included(existing, format));
    editLayout(() => {
      for (const format of includedFormats.length ? includedFormats : formats) {
        existing.boxes[format].included = existing.boxes[format].visible = true;
      }
    });
    renderSources();
  }
});
$('#chat-configure').addEventListener('click', () => chatWidget.open());
$('#tts-chat-configure').addEventListener('click', () => chatWidget.open());
$('#follower-configure').addEventListener('click', () => chatWidget.open());
$('#open-stream-tools').addEventListener('click', streamTools.open);

function isCanvasWidget(kind) {
  return ['text', 'ticker', 'chat', 'followers'].includes(kind) || isStreamTool(kind);
}

function paintOverlay(layout) {
  const box = selected?.boxes[layout.format];
  const overlay = layout.overlay;
  overlay.hidden = !isPresent(layout.format) || !box?.visible || box.included === false || !isVisual(selected) || $('#edit-format').value !== layout.format;
  if (overlay.hidden) return;
  const trimming = !isCanvasWidget(selected.kind) && (cropMode || altHeld || layout.trimming);
  const rect = trimming ? sourcePlacement(box, layout.canvas, selected.media)?.visible ?? box : box;
  Object.assign(overlay.style, { left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` });
  overlay.dataset.crop = trimming;
}

function setAlt(active) {
  if (altHeld === active) return;
  altHeld = active;
  layouts.forEach(paintOverlay);
}

function clearSelection() {
  if (!selected) return;
  selected = undefined;
  cropMode = false;
  renderSources();
}

document.addEventListener('click', event => {
  if (event.button === 0 && !event.composedPath().some(node =>
    node instanceof Element && node.matches('.screen, .sources, #avatar-controls, #preview-controls, dialog, #undo-layout, #redo-layout, .vertical-window')
  )) clearSelection();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !document.querySelector('dialog[open]')) clearSelection();
  if (event.defaultPrevented || !event.ctrlKey || event.altKey || document.querySelector('dialog[open]') ||
    event.target.closest?.('input:not([type="checkbox"], [type="range"], [type="radio"]), textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
  const key = event.key.toLowerCase();
  if ((key === 'z' || key === 'y') && replayLayout(key === 'y' || event.shiftKey)) event.preventDefault();
});

window.addEventListener('keydown', event => { if (event.key === 'Alt') setAlt(true); });
window.addEventListener('keyup', event => { if (event.key === 'Alt') setAlt(false); });
window.addEventListener('blur', () => setAlt(false));

function editingView(layout) {
  const { canvas, screen, frame, overlay } = layout;
  const guides = frame.querySelector('.alignment-guides');
  const [verticalGuide, horizontalGuide] = guides.children;
  const measure = screen.querySelector('.alignment-measure');
  const pixels = (value, size) => Math.round(value * size / 100) || 0;
  const delta = value => value > 0 ? `+${value}` : value;
  let drag;
  let view = { scale: 1, x: 0, y: 0 };
  const applyView = () => {
    frame.style.setProperty('--view-zoom', view.scale);
    frame.style.setProperty('--view-x', `${view.x}px`);
    frame.style.setProperty('--view-y', `${view.y}px`);
    layout.pasteboardPosition = null;
  };
  layout.element.querySelector('.reset-view').addEventListener('click', () => {
    view = { scale: 1, x: 0, y: 0 };
    applyView();
  });
  const resizeObserver = new ResizeObserver(() => { layout.pasteboardPosition = null; });
  resizeObserver.observe(screen);
  screen.addEventListener('wheel', event => {
    if (!event.ctrlKey || drag) return;
    event.preventDefault();
    const next = clamp(view.scale * Math.exp(-event.deltaY * .0018), .27, 3);
    const bounds = screen.getBoundingClientRect();
    const x = event.clientX - bounds.left - bounds.width / 2;
    const y = event.clientY - bounds.top - bounds.height / 2;
    const scale = next / view.scale;
    view = { scale: next, x: x + (view.x - x) * scale, y: y + (view.y - y) * scale };
    applyView();
  }, { passive: false });

  for (const handle of ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']) {
    const grip = document.createElement('span');
    grip.dataset.handle = handle;
    overlay.append(grip);
  }
  screen.addEventListener('pointerdown', event => {
    if (drag || ![0, 1].includes(event.button) || !isPresent(layout.format)) return;
    if (event.button === 1) {
      event.preventDefault();
      drag = { pan: true, x: event.clientX - view.x, y: event.clientY - view.y };
      screen.dataset.panning = 'true';
      screen.setPointerCapture(event.pointerId);
      return;
    }
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * 100 / bounds.width;
    const y = (event.clientY - bounds.top) * 100 / bounds.height;
    if (event.target === layout.alertHandle && layout.alertRect && !layout.program) {
      const alert = streamTools.beginAlertDrag(layout.format, layout.alertRect);
      if (!alert) return;
      event.preventDefault();
      drag = { alert, bounds, x, y, phase: layout.alertRect.phase };
      screen.dataset.alertDrag = 'true';
      layout.editingDrag = true;
      refreshHistory();
      screen.setPointerCapture(event.pointerId);
      return;
    }
    const handle = event.target.dataset.handle;
    const source = handle ? selected : ordered(layout.format).findLast(item => {
      const box = item.boxes[layout.format];
      if (!box.visible || !isVisual(item)) return false;
      const rect = sourcePlacement(box, canvas, item.media)?.visible ?? box;
      return x >= rect.x && y >= rect.y && x <= rect.x + rect.w && y <= rect.y + rect.h;
    });
    if (!source) { clearSelection(); return; }
    selected = source;
    $('#edit-format').value = layout.format;
    const box = source.boxes[layout.format];
    const original = structuredClone(box);
    drag = { box, original, x, y, handle, bounds, before: layoutState(), scene: currentScene(),
      crop: event.altKey || cropMode, placement: sourcePlacement(original, canvas, source.media) };
    layout.editingDrag = true;
    refreshHistory();
    screen.setPointerCapture(event.pointerId);
    renderSources();
  });
  screen.addEventListener('pointermove', event => {
    if (!drag) return;
    if (drag.pan) {
      view.x = event.clientX - drag.x;
      view.y = event.clientY - drag.y;
      applyView();
      return;
    }
    const { box, original, bounds, placement, x, y, handle } = drag;
    const dx = (event.clientX - bounds.left) * 100 / bounds.width - x;
    const dy = (event.clientY - bounds.top) * 100 / bounds.height - y;
    if (drag.alert) {
      if (layout.alertRect?.phase === drag.phase && !layout.program) drag.alert.move(dx / 100, dy / 100);
      return;
    }
    if (drag.kind === undefined) {
      if (Math.hypot(dx * bounds.width / 100, dy * bounds.height / 100) < 2) return;
      drag.kind = placement && (drag.crop || event.altKey) ? 'crop' : handle ? 'resize' : 'move';
      layout.trimming = drag.kind === 'crop';
    }
    if (drag.kind === 'crop') {
      trimByDrag(box, placement, handle ?? nearestEdge(placement.visible, x, y, bounds), dx, dy);
    } else if (drag.kind === 'resize') {
      resizeBox(box, original, handle, dx, dy, event.shiftKey ? placement : null);
    } else {
      const visible = placement?.visible ?? original;
      const rect = { ...visible, x: visible.x + dx, y: visible.y + dy };
      const snap = snapPlacement(rect, bounds, drag.snap);
      drag.snap = snap;
      box.x = original.x + dx + snap.x.shift;
      box.y = original.y + dy + snap.y.shift;
      rect.x += snap.x.shift;
      rect.y += snap.y.shift;
      verticalGuide.style.left = `${snap.x.guide ?? 50}%`;
      horizontalGuide.style.top = `${snap.y.guide ?? 50}%`;
      verticalGuide.dataset.snapped = snap.x.guide !== null;
      horizontalGuide.dataset.snapped = snap.y.guide !== null;
      const { width, height } = layout.resolution;
      const left = pixels(rect.x, width);
      const right = pixels(100 - rect.x - rect.w, width);
      const top = pixels(rect.y, height);
      const bottom = pixels(100 - rect.y - rect.h, height);
      const centerX = delta(pixels(rect.x + rect.w / 2 - 50, width));
      const centerY = delta(pixels(rect.y + rect.h / 2 - 50, height));
      measure.textContent = `Izq. ${left} · Der. ${right} · Arr. ${top} · Ab. ${bottom} px\nCentro X ${centerX} · Y ${centerY} px`;
      guides.hidden = false;
      measure.hidden = false;
    }
    renderLayer();
  });
  screen.addEventListener('lostpointercapture', () => {
    const completed = drag;
    drag = null;
    guides.hidden = true;
    measure.hidden = true;
    layout.trimming = false;
    layout.editingDrag = false;
    delete screen.dataset.panning;
    delete screen.dataset.alertDrag;
    completed?.alert?.commit();
    paintOverlay(layout);
    if (completed?.kind && completed.scene === currentScene()) commitLayout(completed.before);
    refreshHistory();
  });
}

for (const [format, title, ratio] of [['horizontal', 'Horizontal', '16:9'], ['vertical', 'Vertical', '9:16']]) {
  const element = $('#preview-template').content.firstElementChild.cloneNode(true);
  element.dataset.format = format;
  element.querySelector('h2').textContent = title;
  element.querySelector('.ratio').textContent = ratio;
  const canvas = element.querySelector('.program-canvas');
  const overlay = element.querySelector('.transform');
  const screen = element.querySelector('.screen');
  const frame = element.querySelector('.canvas-frame');
  const pasteboard = element.querySelector('.pasteboard');
  const layout = { format, title, element, canvas, overlay, screen, frame, pasteboard, destinations: element.querySelector('.destination'),
    pasteboardContext: pasteboard.getContext('2d'), context: canvas.getContext('2d', { alpha: false }) };
  for (const input of element.querySelectorAll('[data-field]')) layout[input.dataset.field] = input;
  layout.alertHandle = element.querySelector('.alert-drag');
  layout.cameraButton = element.querySelector('.virtual-camera');
  if (format === 'vertical') {
    element.querySelector('.camera-controls').hidden = false;
    layout.cameraButton.addEventListener('click', () => toggleCamera(layout));
    layout.windowButton = element.querySelector('.vertical-window');
    layout.windowButton.addEventListener('click', () => openVerticalWindow(layout));
  }
  layout.mode.value = format === 'horizontal' ? 'record' : 'off';
  layout.mode.addEventListener('change', () => {
    const output = currentScene().outputs[format];
    output.mode = layout.mode.value;
    syncOutput(layout, true);
    updateOutputButtons();
    queueSave();
  });
  layout.resize = () => {
    if (layout.program && verticalWindowOpen(layout)) return;
    const shortSide = Number(layout.quality.value);
    const longSide = shortSide === 720 ? 1280 : 1920;
    const width = format === 'horizontal' ? longSide : shortSide;
    const height = format === 'horizontal' ? shortSide : longSide;
    if (layout.resolution?.width === width) return;
    layout.resolution = { width, height };
    sizePreview(layout, false);
    layout.projector?.report();
    layout.pasteboardPosition = null;
  };
  layout.quality.addEventListener('change', () => {
    currentScene().outputs[format].quality = layout.quality.value;
    layout.resize();
    queueSave();
  });
  layout.streamQuality.addEventListener('change', () => {
    currentScene().outputs[format].streamQuality = layout.streamQuality.value;
    queueSave();
  });
  layout.streamBitrate.addEventListener('change', () => {
    currentScene().outputs[format].streamBitrate = layout.streamBitrate.value;
    queueSave();
  });
  layout.resize();
  new ResizeObserver(([entry]) => { layout.previewWidth = entry.contentRect.width; }).observe(frame);
  layout.stop = element.querySelector('.stop');
  layout.stop.addEventListener('click', () => stopOutput(layout));
  layouts.set(format, layout);
  $('.previews').insertBefore(element, $('#upload-estimate'));
  editingView(layout);
  for (const input of [layout.quality, layout.streamQuality, layout.streamBitrate]) {
    input.addEventListener('change', updateUploadEstimate);
  }
  layout.destinations.querySelector('.light-stream').onclick = () => {
    if (outputRunning(layout)) return;
    const settings = currentScene().outputs[format];
    settings.streamQuality = layout.streamQuality.value = '720';
    settings.streamBitrate = layout.streamBitrate.value = '3000';
    updateUploadEstimate();
    queueSave();
  };
}

function prepareAudio() {
  if (!audio) {
    audio = new AudioContext();
    mix = audio.createGain();
    layouts.forEach(layout => {
      layout.audioOutput = audio.createMediaStreamDestination();
      mix.connect(layout.audioOutput);
    });
    syncMusic();
  }
}

async function ensureAudio() {
  prepareAudio();
  return audio.resume();
}

function connectAudio(source, stream) {
  source.audio = audio.createMediaStreamSource(stream);
  if (source.master || ['device', 'audioinput'].includes(source.kind)) {
    source.audioDevice = stream.getAudioTracks()[0]?.getSettings().deviceId || source.devices?.audioinput?.id;
  }
  routeAudio(source);
}

function routeAudio(source) {
  source.headphones = audio.createGain();
  source.headphones.gain.value = 0;
  source.meter = audio.createAnalyser();
  source.meter.fftSize = 256;
  source.samples = new Float32Array(source.meter.fftSize);
  source.audio.connect(source.meter);
  source.meter.connect(source.headphones).connect(audio.destination);
  source.routes = new Map();
  layouts.forEach(layout => {
    const gain = audio.createGain();
    gain.gain.value = 0;
    source.meter.connect(gain).connect(layout.audioOutput);
    source.routes.set(layout.format, gain);
  });
  applyVolume();
}

function addSource(source, formats = [...layouts.keys()].filter(isPresent)) {
  source.id ??= crypto.randomUUID();
  source.level ??= 100;
  source.audible ??= source.kind === 'device' || source.kind === 'audioinput' || source.kind === 'audio';
  source.boxes ??= Object.fromEntries([...layouts.keys()].map(key => {
    const box = source.kind === 'chat' ? (key === 'horizontal' ? { x: 66, y: 46, w: 31, h: 49 } : { x: 8, y: 60, w: 84, h: 32 }) :
      source.kind === 'followers' ? (key === 'horizontal' ? { x: 4, y: 8, w: 36, h: 15 } : { x: 7, y: 9, w: 86, h: 14 }) :
      isStreamTool(source.kind) ? (key === 'horizontal' ? { x: 53, y: 12, w: 42, h: 70 } : { x: 7, y: 16, w: 86, h: 55 }) :
      source.kind === 'ticker' ? { x: 0, y: key === 'horizontal' ? 90 : 80, w: 100, h: key === 'horizontal' ? 8 : 4 } :
      source.kind === 'text' ? { x: 7, y: 79, w: 86, h: 14 } :
      !ordered(key).some(isVisual) ? { x: 0, y: 0, w: 100, h: 100 } : { x: 59, y: 58, w: 36, h: 36 };
    return [key, { ...box, visible: true, fit: 'contain', crop: emptyCrop(), order: (ordered(key).at(-1)?.boxes[key].order ?? -1) + 1 }];
  }));
  for (const format of layouts.keys()) source.boxes[format].included = formats.includes(format);
  sources.push(source);
  liveSources.set(source.id, source);
  selected = source;
  if (!formats.includes($('#edit-format').value)) $('#edit-format').value = formats[0];
  renderSources();
  queueSave();
}

function isVisual(source) {
  return source.kind !== 'audioinput' && source.kind !== 'audio';
}

function releaseSource(source) {
  avatarControls.detach(source);
  if (source.stream) source.stream.getTracks().forEach(track => track.stop());
  if (source.media instanceof HTMLMediaElement) source.media.pause();
  source.audio?.disconnect();
  source.headphones?.disconnect();
  source.meter?.disconnect();
  source.routes?.forEach(gain => gain.disconnect());
  if (source.url) URL.revokeObjectURL(source.url);
  source.peer?.close();
  for (const key of ['stream', 'media', 'audio', 'audioDevice', 'headphones', 'meter', 'samples', 'routes', 'url', 'meterElement', 'peer']) delete source[key];
}

const lastInputs = new WeakMap();

async function useStream(source, stream, current) {
  try {
    let video;
    if (stream.getVideoTracks().length) {
      video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      if (current) await bounded(video.play(), 5000);
      else await video.play();
    }
    if (current && (!current() || stream.getTracks().some(track => track.readyState !== 'live'))) {
      throw new DOMException('Se interrumpió la conexión.', 'AbortError');
    }
    const hasAudio = stream.getAudioTracks().length > 0;
    if (hasAudio) prepareAudio();
    releaseSource(source);
    source.stream = stream;
    if (video) source.media = video;
    if (hasAudio) connectAudio(source, stream);
    if (source.kind === 'device' || source.kind === 'audioinput') {
      const inputs = {};
      for (const track of stream.getTracks()) {
        const id = track.getSettings().deviceId;
        if (id) inputs[track.kind + 'input'] = { id, label: track.label };
      }
      lastInputs.set(source, inputs);
      restartMessages.delete(source);
    }
    for (const track of stream.getTracks()) track.addEventListener('ended', () => {
      if (source.stream !== stream) return;
      releaseSource(source);
      restartMessages.delete(source);
      renderSources();
      feedback(`Se desconectó ${source.name}. Puedes volver a conectarla desde Fuentes.`);
    }, { once: true });
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    if (source.stream === stream) releaseSource(source);
    throw error;
  }
}

async function capture(kind, previous, formats) {
  void ensureAudio();
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: { ideal: 30, max: 30 } }, audio: { restrictOwnAudio: true },
    selfBrowserSurface: 'exclude', systemAudio: 'exclude', windowAudio: 'window', surfaceSwitching: 'exclude'
  });
  const source = previous || { kind, name: captureNames[kind], level: 100, audible: false };
  await useStream(source, stream);
  if (previous) renderSources();
  else addSource(source, formats);
  applyVolume();
  feedback(source.meter ? 'Fuente conectada. Puedes habilitar su audio en el mezclador.' : 'Fuente conectada sin pista de audio.');
}

async function attachAvatar(source, report = false) {
  if (source.connecting || source.stream) return;
  source.connecting = true;
  let link;
  try {
    link = await connectAvatar(request);
    const current = () => liveSources.get(source.id) === source && !source.stream && link.peer.connectionState === 'connected';
    if (!current()) {
      link.peer.close();
      return;
    }
    await useStream(source, link.stream, current);
    source.peer = link.peer;
    avatarControls.attach(source, link);
    link.peer.addEventListener('connectionstatechange', () => {
      const disconnect = () => {
        if (source.peer !== link.peer || link.peer.connectionState === 'connected') return;
        releaseSource(source);
        renderSources();
      };
      if (['failed', 'closed'].includes(link.peer.connectionState)) disconnect();
      else if (link.peer.connectionState === 'disconnected') setTimeout(disconnect, 5000);
    });
    if (report) feedback('Avatar Studio conectado.');
  } catch (error) {
    link?.peer.close();
    if (report) feedback(error.message, true);
  } finally {
    source.connecting = false;
    if (source.stream || report) renderSources();
  }
}

setInterval(() => {
  for (const source of sources) if (source.kind === 'avatar' && !source.stream) void attachAvatar(source);
}, 6500);

function showLibrary() {
  $('#media-library').replaceChildren(new Option('Selecciona un archivo…', ''),
    ...[...library.values()].filter(asset => asset.usage !== 'wheel').map(asset => new Option(asset.name, asset.id)));
  $('#source-library').replaceChildren(new Option('Selecciona una fuente…', ''),
    ...[...reusableSources().values()].map(source => new Option(source.name, source.id)));
}

function reusableSources() {
  const active = new Set(sources.map(source => source.id));
  const catalog = new Map();
  for (const scene of scenes.values()) {
    if (scene.id === sceneId) continue;
    for (const layer of scene.layers) {
      if (!active.has(layer.id)) catalog.set(layer.id, layer);
    }
  }
  return catalog;
}

$('#open-sources').addEventListener('click', () => {
  showLibrary();
  const present = [...layouts.keys()].filter(isPresent);
  const scope = $('#source-scope');
  for (const option of scope.options) option.disabled = option.value === 'both' ? present.length < 2 : !present.includes(option.value);
  scope.value = present.length > 1 ? 'both' : present[0];
  $('#source-dialog').showModal();
});

for (const button of document.querySelectorAll('[data-add]')) {
  button.addEventListener('click', async () => {
    const kind = button.dataset.add;
    if (kind === 'media') return $('#media').click();
    const formats = addFormats();
    $('#source-dialog').close();
    if (kind === 'text') return addSource({ kind, name: 'Texto', text: 'Título en pantalla' }, formats);
    if (kind === 'ticker') return addSource({ kind, name: 'Cinta de noticias', text: '' }, formats);
    if (kind === 'followers') return addSource({ kind, name: 'Alertas de seguidores' }, formats);
    if (isStreamTool(kind)) {
      addSource({ kind, name: streamToolLabel(kind) }, formats);
      if (kind === 'wheel') direction.show('wheel');
      else streamTools.open();
      return;
    }
    if (kind === 'chat') {
      addSource({ kind, name: 'Chat combinado' }, formats);
      if (!chatWidget.serialize()) chatWidget.open();
      return;
    }
    if (kind === 'avatar') {
      const source = { kind, name: captureNames[kind] };
      addSource(source, formats);
      return void attachAvatar(source, true);
    }
    if (kind === 'device' || kind === 'audioinput') return void showDevices(kind, undefined, formats);
    try {
      await capture(kind, undefined, formats);
    } catch (error) {
      feedback(error.name === 'NotAllowedError' ? 'El selector se cerró sin compartir una fuente.' : `No se pudo capturar la fuente: ${error.message}`, true);
    }
  });
}

async function mediaElement(source) {
  const asset = library.get(source.asset);
  if (!asset) throw new Error('No encuentro ese archivo en la biblioteca.');
  const media = document.createElement({ image: 'img', audio: 'audio', video: 'video' }[source.kind]);
  source.url = URL.createObjectURL(asset.file);
  media.src = source.url;
  source.media = media;
  try {
    if (source.kind === 'image') await media.decode();
    else {
      prepareAudio();
      media.loop = source.loop ?? true;
      media.playsInline = true;
      source.audio = audio.createMediaElementSource(media);
      routeAudio(source);
      if (source.kind === 'video') await media.play().catch(() => {});
    }
  } catch (error) {
    releaseSource(source);
    throw error;
  }
}

async function addFromLibrary(asset, formats) {
  if (!asset) return;
  const kind = asset.type.split('/')[0];
  if (!['image', 'video', 'audio'].includes(kind)) throw new Error('Formato de archivo no admitido.');
  const source = { asset: asset.id, kind, name: asset.name, level: 100, audible: kind !== 'image', loop: kind === 'video' };
  await mediaElement(source);
  addSource(source, formats);
  applyVolume();
  if ($('#source-dialog').open) $('#source-dialog').close();
  feedback('Archivo añadido.');
}

$('#media').addEventListener('change', async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  const formats = addFormats();
  try {
    const asset = await addMedia(file);
    library.set(asset.id, asset);
    await addFromLibrary(asset, formats);
  } catch (error) { feedback(`No se pudo abrir el archivo: ${error.message}`, true); }
});

$('#reuse-media').addEventListener('click', () => void addFromLibrary(library.get($('#media-library').value), addFormats())
  .catch(error => feedback(error.message, true)));

$('#reuse-source').addEventListener('click', async () => {
  const saved = reusableSources().get($('#source-library').value);
  if (!saved) return;
  const formats = addFormats();
  const source = liveSources.get(saved.id) ?? {};
  Object.assign(source, structuredClone(saved));
  for (const format of layouts.keys()) source.boxes[format].order = (ordered(format).at(-1)?.boxes[format].order ?? -1) + 1;
  try {
    if (source.asset && !source.media) await mediaElement(source);
    addSource(source, formats);
    applyVolume();
    $('#source-dialog').close();
  } catch (error) { feedback(error.message, true); }
});

async function refreshDevices() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  for (const [kind, selector, preferred] of [['videoinput', '#video-device', /USB2 Video/i],
    ['audioinput', '#audio-device', /USB2 Digital Audio/i]]) {
    const select = $(selector);
    const matches = devices.filter(device => device.kind === kind && device.deviceId && device.deviceId !== 'default' && device.deviceId !== 'communications');
    select.replaceChildren(new Option(kind === 'audioinput' && deviceRequest.kind === 'device' ? 'Sin audio' : 'Dispositivo predeterminado',
      kind === 'audioinput' && deviceRequest.kind === 'device' ? 'none' : 'default'),
    ...matches.map((device, index) => new Option(device.label || `Dispositivo ${index + 1}`, device.deviceId)));
    const saved = deviceRequest.source?.devices?.[kind];
    const match = matches.find(device => device.deviceId === saved?.id || (saved?.label && device.label === saved.label));
    const suggested = deviceRequest.kind === 'device' ? matches.find(device => preferred.test(device.label)) : null;
    if (saved?.id === 'none') select.value = 'none';
    else if (match || suggested) select.value = (match || suggested).deviceId;
  }
  $('#device-status').textContent = 'Si no ves el nombre de tu capturadora, permite que Windows liste los dispositivos.';
}

async function showDevices(kind, source, formats) {
  deviceRequest = { kind, source, formats };
  $('#device-title').textContent = captureNames[kind];
  $('#video-device-label').hidden = kind !== 'device';
  $('#device-dialog').showModal();
  try { await refreshDevices(); }
  catch (error) { $('#device-status').textContent = error.message; }
}

function deviceConstraints(id) {
  return id && !['default', 'none'].includes(id) ? { deviceId: { exact: id } } : {};
}

function videoConstraints(id) {
  return { ...deviceConstraints(id), width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
}

async function getPhysicalMedia(options, videoLabel) {
  if (!options.video || !/\bUSB2 Video\b/i.test(videoLabel ?? '')) return navigator.mediaDevices.getUserMedia(options);
  try {
    return await navigator.mediaDevices.getUserMedia({ ...options, video: { ...options.video, width: { exact: 1920 },
      height: { exact: 1080 }, frameRate: { min: 29.97, ideal: 30, max: 30 }, resizeMode: { exact: 'none' } } });
  } catch (error) {
    if (error.name !== 'OverconstrainedError') throw error;
    return navigator.mediaDevices.getUserMedia(options);
  }
}

function audioConstraints(id) {
  return { ...deviceConstraints(id), echoCancellation: false, noiseSuppression: false, autoGainControl: false };
}

function restartStatus(source, message, failed = false) {
  restartMessages.set(source, message);
  feedback(source.name + ' · ' + message, failed);
}

async function restartPhysical(source) {
  if (!source?.devices || restarting.has(source) || switchingScene) return;
  const devices = structuredClone(source.devices);
  // Prefer the actual endpoint even if the user initially chose the system default.
  for (const kind of ['videoinput', 'audioinput']) {
    const endpoint = lastInputs.get(source)?.[kind];
    if (devices[kind]?.id === 'default' && endpoint) devices[kind] = endpoint;
  }
  restarting.add(source);
  const current = () => liveSources.get(source.id) === source && !source.stream;
  try {
    if (devices.audioinput?.id && devices.audioinput.id !== 'none') {
      prepareAudio();
      void audio.resume().catch(() => {});
    }
    restartStatus(source, 'Reiniciando la conexión…');
    releaseSource(source);
    renderSources();
    const result = await reopenCapture({
      devices, video: source.kind === 'device', current,
      enumerate: () => navigator.mediaDevices.enumerateDevices(),
      open: (camera, input) => getPhysicalMedia({
        video: camera ? videoConstraints(camera) : false,
        audio: input ? audioConstraints(input) : false
      }, devices.videoinput?.label),
      attach: stream => useStream(source, stream, current)
    });
    if (!result || !source.stream) return;
    restartStatus(source, result.missingAudio ?
      'Video recuperado sin audio. Conecta la entrada de audio y vuelve a intentar.' :
      'Conexión reiniciada.', result.missingAudio);
  } catch (error) {
    if (current()) restartStatus(source, error.message + ' Revisa el USB y vuelve a intentar o configura el dispositivo.', true);
  } finally {
    restarting.delete(source);
    renderSources();
  }
}

function restartControl(source) {
  const control = document.createElement('div');
  control.className = 'restart-control';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'restart-source';
  button.dataset.busy = String(restarting.has(source));
  button.disabled = switchingScene || restarting.has(source);
  button.textContent = restarting.has(source) ? 'Reiniciando…' : 'Reiniciar conexión';
  button.setAttribute('aria-label', button.textContent + ' · ' + source.name);
  button.title = 'Cierra y abre de nuevo esta entrada sin detener las salidas';
  button.addEventListener('click', () => void restartPhysical(source));
  control.append(button);
  if (restartMessages.has(source)) {
    const status = document.createElement('span');
    status.className = 'source-note';
    status.textContent = restartMessages.get(source);
    control.append(status);
  }
  return control;
}

async function restorePhysical(source) {
  if (source.stream || !source.devices || restarting.has(source)) return;
  const permitted = async name => (await navigator.permissions.query({ name }).catch(() => null))?.state === 'granted';
  const camera = source.kind === 'device' && await permitted('camera');
  const microphone = source.devices.audioinput?.id !== 'none' && Boolean(source.devices.audioinput?.id) && await permitted('microphone');
  if (!camera && source.kind === 'device') return;
  if (!camera && !microphone) return;
  const devices = await navigator.mediaDevices.enumerateDevices();
  const resolveDevice = kind => {
    const saved = source.devices[kind];
    if (saved?.id === 'default') return 'default';
    return devices.find(device => device.kind === kind && device.deviceId === saved?.id)?.deviceId ??
      devices.find(device => device.kind === kind && device.label && device.label === saved?.label)?.deviceId;
  };
  const video = camera ? resolveDevice('videoinput') : null;
  const input = microphone ? resolveDevice('audioinput') : null;
  if ((source.kind === 'device' && !video) || (!video && !input)) return;
  const findTrack = (kind, id, savedKind) => {
    if (!id) return null;
    return [...liveSources.values()].filter(item => item !== source && item.devices?.[savedKind]?.id === id)
      .flatMap(item => item.stream?.getTracks() ?? []).find(track => track.kind === kind && track.readyState === 'live') ?? null;
  };
  const videoTrack = findTrack('video', video, 'videoinput');
  const audioTrack = findTrack('audio', input, 'audioinput');
  const options = { video: Boolean(video && !videoTrack) && videoConstraints(video), audio: Boolean(input && !audioTrack) && audioConstraints(input) };
  let stream;
  try {
    stream = options.video || options.audio ? await getPhysicalMedia(options, source.devices.videoinput?.label) : new MediaStream();
  } catch (error) {
    if (!video || !options.audio) throw error;
    stream = options.video ? await getPhysicalMedia({ video: options.video }, source.devices.videoinput?.label) : new MediaStream();
  }
  if (videoTrack) stream.addTrack(videoTrack.clone());
  if (audioTrack) stream.addTrack(audioTrack.clone());
  if (source.stream) {
    stream.getTracks().forEach(track => track.stop());
    return;
  }
  await useStream(source, stream);
  if (audio) void audio.resume().catch(() => {});
}

$('#device-permission').addEventListener('click', async () => {
  const button = $('#device-permission');
  button.disabled = true;
  $('#device-connect').disabled = true;
  const temporary = [];
  try {
    if (deviceRequest.kind === 'device') {
      temporary.push(await navigator.mediaDevices.getUserMedia({ video: true }));
    }
    temporary.push(await navigator.mediaDevices.getUserMedia({ audio: true }));
    await refreshDevices();
  } catch (error) {
    try { await refreshDevices(); } catch {}
    $('#device-status').textContent = `No se pudieron listar todos los dispositivos: ${error.message}`;
  }
  finally {
    temporary.forEach(stream => stream.getTracks().forEach(track => track.stop()));
    button.disabled = false;
    $('#device-connect').disabled = false;
  }
});

$('#device-connect').addEventListener('click', async () => {
  const button = $('#device-connect');
  button.disabled = true;
  try {
    await ensureAudio();
    const { kind, source: previous, formats } = deviceRequest;
    const video = $('#video-device').value;
    const input = $('#audio-device').value;
    const currentDevice = (selector, id) => ({ id, label: $(selector).selectedOptions[0]?.textContent });
    const oldVideo = previous?.stream?.getVideoTracks()[0];
    const oldAudio = previous?.stream?.getAudioTracks()[0];
    const keepVideo = kind === 'device' && oldVideo?.readyState === 'live' && previous.devices?.videoinput?.id === video;
    const keepAudio = input !== 'none' && oldAudio?.readyState === 'live' && previous.devices?.audioinput?.id === input;
    const options = {
      video: kind === 'device' && !keepVideo && videoConstraints(video),
      audio: input !== 'none' && !keepAudio && audioConstraints(input)
    };
    const stream = options.video || options.audio ? await getPhysicalMedia(options, currentDevice('#video-device', video).label) : new MediaStream();
    if (keepVideo) stream.addTrack(oldVideo.clone());
    if (keepAudio) stream.addTrack(oldAudio.clone());
    const source = previous || { kind, level: 100, audible: true, name: kind === 'device' ? 'Captura PS5' : currentDevice('#audio-device', input).label };
    await useStream(source, stream);
    source.devices = { videoinput: currentDevice('#video-device', video), audioinput: currentDevice('#audio-device', input) };
    if (previous) renderSources();
    else addSource(source, formats);
    applyVolume();
    queueSave();
    $('#device-dialog').close();
    feedback(stream.getAudioTracks().length ? `Conectado: ${source.name}.` : `${source.name} está conectada sin audio. Usa Configurar dispositivo para elegir una entrada.`);
  } catch (error) {
    $('#device-status').textContent = `No se pudo abrir: ${error.message}. Comprueba si OBS está usando la capturadora.`;
  } finally { button.disabled = false; }
});

function setMic(active) {
  const button = $('#mic');
  button.setAttribute('aria-pressed', active);
  button.textContent = active ? 'Silenciar micrófono' : 'Activar micrófono';
}

async function startMic() {
  const button = $('#mic');
  if (microphone || button.disabled) return;
  button.disabled = true;
  let stream;
  try {
    prepareAudio();
    void audio.resume().catch(() => {});
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const input = { stream, name: 'Micrófono', level: 100, audible: true, master: true };
    connectAudio(input, stream);
    microphone = input;
    setMic(true);
    renderMixer();
    stream.getAudioTracks()[0].addEventListener('ended', () => {
      releaseSource(input);
      if (microphone === input) microphone = null;
      setMic(Boolean(microphone));
      renderMixer();
    }, { once: true });
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    feedback(`No se pudo activar el micrófono: ${error.message}`, true);
  } finally {
    button.disabled = false;
  }
}

$('#mic').addEventListener('click', () => {
  microphoneEnabled = !microphone;
  if (microphone) {
    releaseSource(microphone);
    microphone = null;
    setMic(false);
    renderMixer();
  } else void startMic();
  queueSave();
});

function removeSource(source) {
  const index = sources.indexOf(source);
  if (index < 0) return;
  sources.splice(index, 1);
  if (![...scenes.values()].some(scene => scene.id !== sceneId && scene.layers.some(layer => layer.id === source.id)) &&
    ![...layouts.values()].some(layout => layout.program?.layers.some(layer => layer.source === source))) {
    releaseSource(source);
    liveSources.delete(source.id);
  }
  if (selected === source) selected = sources.at(-1);
  renderSources();
  queueSave();
}

const monitorEnabled = (kind, preference) => preference ?? ['device', 'audioinput', 'audio', 'video'].includes(kind);

function syncMusic() {
  const routes = new Map();
  for (const layout of layouts.values()) {
    const scene = layout.program?.scene ?? (isPresent(layout.format) ? currentScene() : null);
    if (!scene || !layout.audioOutput) continue;
    if (!routes.has(scene)) routes.set(scene, []);
    routes.get(scene).push(layout.audioOutput);
  }
  backgroundMusic.setRoutes(routes);
}

function applyVolume() {
  syncMusic();
  const inputs = [microphone, ...liveSources.values()].filter(source => source?.meter);
  const routes = new Map();
  const monitor = new Map();
  const choose = (map, source, level, route) => {
    const key = source.audioDevice || source;
    if (level > (map.get(key)?.level ?? 0)) map.set(key, { level, route });
  };
  for (const [format, layout] of layouts) {
    const track = new Map();
    for (const source of inputs) {
      const input = source.master ? source : layout.program ? layout.program.layers.find(item => item.source === source) :
        isPresent(format) && sources.includes(source) && included(source, format) ? source : null;
      if (!input?.audible) continue;
      const level = input.level / 100;
      const factor = source.master || source.kind === 'audioinput' ? 1 : direction.gain(layout);
      choose(track, source, level * factor, source.routes.get(format));
      if (monitorEnabled(source.kind, input.monitor)) choose(monitor, source, level, source.headphones);
    }
    for (const { level, route } of track.values()) routes.set(route, level);
  }
  for (const { level, route } of monitor.values()) routes.set(route, level);
  for (const source of inputs) {
    for (const gain of [...source.routes.values(), source.headphones]) gain.gain.value = routes.get(gain) ?? 0;
  }
}

function renderMixer() {
  applyVolume();
  const inputs = [microphone, ...sources].filter(source => source?.meter);
  $('#mixer').replaceChildren(...inputs.map(source => {
    const row = document.createElement('div');
    row.className = 'mixer-row';
    const name = document.createElement('span');
    name.textContent = source.name;
    const mute = document.createElement('button');
    mute.type = 'button';
    const updateMute = () => { mute.textContent = source.audible ? 'Silenciar' : 'Activar'; mute.setAttribute('aria-pressed', !source.audible); };
    updateMute();
    mute.addEventListener('click', () => { source.audible = !source.audible; applyVolume(); updateMute(); queueSave(); });
    const volume = document.createElement('input');
    volume.type = 'range';
    volume.min = 0;
    volume.max = 100;
    volume.value = source.level;
    volume.setAttribute('aria-label', `Volumen de ${source.name}`);
    volume.addEventListener('input', () => { source.level = Number(volume.value); applyVolume(); queueSave(); });
    const meter = document.createElement('meter');
    meter.max = 1;
    meter.value = 0;
    meter.setAttribute('aria-label', `Nivel de ${source.name}`);
    source.meterElement = meter;
    const speaker = document.createElement('button');
    speaker.type = 'button';
    speaker.className = 'speaker';
    speaker.title = 'Si activas esto, también podrás escucharlo en tu computador.';
    speaker.append($('#speaker-icon').content.cloneNode(true));
    speaker.setAttribute('aria-label', `Escuchar ${source.name} en el computador`);
    const monitoring = () => monitorEnabled(source.kind, source.monitor);
    speaker.setAttribute('aria-pressed', monitoring());
    speaker.addEventListener('click', () => {
      source.monitor = !monitoring();
      applyVolume();
      speaker.setAttribute('aria-pressed', source.monitor);
      queueSave();
    });
    row.append(name, meter, volume, mute, speaker);
    if (source.kind === 'audio' || source.kind === 'video') {
      const play = document.createElement('button');
      play.type = 'button';
      play.textContent = source.media.paused ? 'Reproducir' : 'Pausar';
      play.addEventListener('click', async () => {
        try {
          if (source.media.paused) { await ensureAudio(); await source.media.play(); }
          else source.media.pause();
          play.textContent = source.media.paused ? 'Reproducir' : 'Pausar';
        } catch (error) { feedback(error.message, true); }
      });
      const loop = document.createElement('button');
      loop.type = 'button';
      loop.textContent = 'Bucle';
      loop.setAttribute('aria-pressed', Boolean(source.loop));
      loop.addEventListener('click', () => {
        source.loop = source.media.loop = !source.loop;
        loop.setAttribute('aria-pressed', source.loop);
        queueSave();
      });
      const mediaControls = document.createElement('div');
      mediaControls.className = 'actions';
      mediaControls.append(play, loop);
      row.append(mediaControls);
    }
    return row;
  }));
  if (!inputs.length) $('#mixer').textContent = 'Añade una entrada o activa el micrófono.';
}

setInterval(() => {
  for (const source of [microphone, ...sources]) {
    if (!source?.meter || !source.meterElement) continue;
    source.meter.getFloatTimeDomainData(source.samples);
    const peak = source.samples.reduce((value, sample) => Math.max(value, Math.abs(sample)), 0);
    source.meterElement.value = source.audible ? Math.min(1, peak * source.level / 100) : 0;
  }
}, 100);

function reorder(source, target, format) {
  const layerOrder = ordered(format);
  const current = layerOrder.indexOf(source);
  if (current < 0 || target < 0 || target >= layerOrder.length) return;
  layerOrder.splice(current, 1);
  layerOrder.splice(target, 0, source);
  editLayout(() => layerOrder.forEach((item, index) => { item.boxes[format].order = index; }));
  renderSources();
}

function sourceVisibility(source) {
  const group = document.createElement('div');
  group.className = 'source-visibility';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', `Visibilidad de ${source.name}`);
  const choices = [
    { key: 'horizontal', label: 'Horizontal', text: 'H', formats: ['horizontal'] },
    { key: 'vertical', label: 'Vertical', text: 'V', formats: ['vertical'] },
    { key: 'both', label: 'Ambos formatos', formats: ['horizontal', 'vertical'] }
  ].map(choice => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = choice.text ? 'visibility-format' : 'eye';
    button.dataset.visibility = choice.key;
    if (choice.text) button.textContent = choice.text;
    else button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/><path class="eye-slash" d="m3 3 18 18"/></svg>';
    const formats = choice.formats.filter(format => isPresent(format) && included(source, format));
    button.disabled = formats.length === 0;
    button.setAttribute('aria-label', `${source.name} · ${formats.length === 1 ? (formats[0] === 'horizontal' ? 'Horizontal' : 'Vertical') : choice.label}`);
    group.append(button);
    return { button, choice, formats };
  });
  function refresh() {
    for (const { button, formats, choice } of choices) {
      const visible = formats.filter(format => source.boxes[format].visible).length;
      const label = formats.length === 1 ? formats[0] : choice.label.toLowerCase();
      button.setAttribute('aria-pressed', visible > 0 && visible < formats.length ? 'mixed' : String(visible > 0));
      button.title = formats.length ? `${visible ? 'Ocultar' : 'Mostrar'} en ${label}` : `La fuente no está incluida en ${label}`;
    }
  }
  for (const { button, formats } of choices) button.addEventListener('click', () => {
    const show = !formats.some(format => source.boxes[format].visible);
    direction.visibility(source, show, formats);
    editLayout(() => { for (const format of formats) source.boxes[format].visible = show; });
    refresh();
    if (source.kind === 'wheel') direction.refresh();
    renderLayer();
    updateOutputButtons();
  });
  refresh();
  return group;
}

function renderSources() {
  ticker.sync(currentScene(), sources, streamTools.clock);
  avatarControls.update(sources.some(source => source.kind === 'avatar'));
  direction.refresh();
  const format = $('#edit-format').value;
  const panel = $('#sources');
  panel.replaceChildren(...ordered(format).reverse().map(source => {
    const row = document.createElement('div');
    row.className = 'source-row';
    row.draggable = true;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'source';
    button.textContent = source.name;
    button.setAttribute('aria-pressed', source === selected);
    button.addEventListener('click', () => { selected = source; cropMode = false; renderSources(); });
    row.addEventListener('dragstart', event => event.dataTransfer.setData('text/plain', source.id));
    row.addEventListener('dragover', event => event.preventDefault());
    row.addEventListener('drop', event => {
      event.preventDefault();
      const dragged = sources.find(item => item.id === event.dataTransfer.getData('text/plain'));
      if (dragged && dragged !== source) reorder(dragged, ordered(format).indexOf(source), format);
    });
    row.append(button);
    if (isVisual(source)) row.append(sourceVisibility(source));
    const videoTrack = source.kind === 'device' && source.stream?.getVideoTracks()[0];
    if (videoTrack || (captureNames[source.kind] && !source.stream) || (source.asset && !source.media)) {
      const note = document.createElement('span');
      note.className = 'source-note';
      if (videoTrack) {
        const { width, height, frameRate } = videoTrack.getSettings();
        note.textContent = width && height ? `Entrada ${width} × ${height}${frameRate ? ` · ${Math.round(frameRate)} fps negociados` : ''}` : 'Entrada de video conectada';
        if (!source.meter) note.textContent += ' · Sin audio';
      } else note.textContent = source.asset ? 'Archivo no disponible' : 'Pendiente de conexión';
      row.append(note);
    }
    if (source.devices && ['device', 'audioinput'].includes(source.kind)) row.append(restartControl(source));
    return row;
  }));
  if (!sources.length) panel.textContent = 'Añade una fuente para empezar.';
  renderLayer();
  renderMixer();
  updateOutputButtons();
}

const selectedBox = () => selected?.boxes[$('#edit-format').value];
const effectCircle = $('#effect-circle');
const effectFeather = $('#effect-feather');
const effectFrame = $('#effect-frame');
const effectFile = $('#effect-frame-file');
const frameImages = new Map();
let frameLibrarySize;

function isPng(asset) {
  return asset.type === 'image/png' || /\.png$/i.test(asset.name);
}

function frameImage(id) {
  const asset = library.get(id);
  if (!asset) return;
  if (!frameImages.has(id)) {
    const entry = {};
    frameImages.set(id, entry);
    void createImageBitmap(asset.file).then(bitmap => { entry.bitmap = bitmap; }).catch(() => {});
  }
  return frameImages.get(id).bitmap;
}

function renderMediaEffects(box) {
  const panel = $('#media-effects');
  panel.hidden = !isVisual(selected) || isCanvasWidget(selected.kind);
  if (panel.hidden) return;
  if (frameLibrarySize !== library.size) {
    frameLibrarySize = library.size;
    effectFrame.replaceChildren(new Option('Sin marco', ''), ...[...library.values()]
      .filter(isPng).map(asset => new Option(asset.name, asset.id)));
  }
  const effects = box.effects;
  effectCircle.checked = Boolean(effects?.circle);
  effectFeather.value = effects?.feather ?? 16;
  $('#effect-feather-control').hidden = !effectCircle.checked;
  effectFrame.value = effects?.frameId ?? '';
}

effectCircle.addEventListener('change', () => {
  const box = selectedBox();
  editLayout(() => { (box.effects ??= {}).circle = effectCircle.checked; });
  renderMediaEffects(box);
});
effectFeather.addEventListener('change', () => {
  if (!effectFeather.validity.valid || !Number.isFinite(effectFeather.valueAsNumber)) return;
  editLayout(() => { (selectedBox().effects ??= {}).feather = effectFeather.valueAsNumber; });
});
effectFrame.addEventListener('change', () => {
  editLayout(() => { (selectedBox().effects ??= {}).frameId = effectFrame.value; });
});
$('#effect-frame-import').addEventListener('click', () => effectFile.click());
effectFile.addEventListener('change', async () => {
  const [file] = effectFile.files;
  effectFile.value = '';
  const sourceId = selected?.id;
  const scene = currentScene();
  const format = $('#edit-format').value;
  if (!file || !sourceId) return;
  try {
    const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    if (signature.join(',') !== '137,80,78,71,13,10,26,10') throw new Error('El archivo debe ser un PNG.');
    const bitmap = await createImageBitmap(file);
    let asset;
    try { asset = await addMedia(file); }
    catch (error) { bitmap.close(); throw error; }
    library.set(asset.id, asset);
    frameImages.set(asset.id, { bitmap });
    const layers = scene === currentScene() ? sources : scene.layers;
    const box = layers.find(layer => layer.id === sourceId)?.boxes[format];
    if (box) {
      const assignFrame = () => { (box.effects ??= {}).frameId = asset.id; };
      if (scene === currentScene()) editLayout(assignFrame);
      else assignFrame();
    }
    renderLayer();
    queueSave();
  } catch (error) { feedback(`No se pudo importar el marco. ${error.message}`, true); }
});

const geometry = document.querySelectorAll('[data-geometry]');
const cropInputs = document.querySelectorAll('[data-crop]');

function renderLayer() {
  $('#layer').hidden = !selected || !included(selected, $('#edit-format').value);
  layouts.forEach(paintOverlay);
  if ($('#layer').hidden) return;
  const box = selectedBox();
  const precise = value => Math.round(value * 10) / 10;
  for (const input of geometry) input.value = precise(box[input.dataset.geometry]);
  for (const input of cropInputs) input.value = precise(box.crop[input.dataset.crop]);
  $('#fit').value = box.fit;
  $('#source-name').value = selected.name;
  $('#layer-scope').value = [...layouts.keys()].every(format => included(selected, format)) ? 'both' :
    [...layouts.keys()].find(format => included(selected, format));
  $('#text-label').hidden = selected.kind !== 'text';
  $('#ticker-options').hidden = selected.kind !== 'ticker';
  if (selected.kind === 'ticker') {
    $('#ticker-text').value = tickerDrafts.get(currentScene())?.get(selected.id) ?? selected.text;
    $('#ticker-direction').value = box.tickerDirection ?? 'left';
    $('#ticker-speed').value = String(box.tickerSpeed ?? 3);
    $('#ticker-theme').value = box.tickerTheme ?? 'mint';
    $('#ticker-pause').textContent = box.tickerPaused ? 'Reanudar cinta' : 'Pausar cinta';
  }
  $('#chat-source-options').hidden = selected.kind !== 'chat';
  $('#follower-options').hidden = selected.kind !== 'followers';
  $('#fit-label').hidden = isCanvasWidget(selected.kind);
  renderMediaEffects(box);
  $('#text-value').value = selected.text ?? '';
  $('#title-align').value = box.titleAlign ?? 'left';
  $('#title-style').value = box.titleStyle ?? 'green';
  $('#crop-mode').disabled = isCanvasWidget(selected.kind) || !isVisual(selected);
  $('#crop-mode').setAttribute('aria-pressed', cropMode);
  $('#crop-values').hidden = !cropMode;
  $('#reset-crop').disabled = !Object.values(box.crop).some(Boolean);
  const configurable = ['device', 'audioinput'].includes(selected.kind);
  $('#reconnect-source').disabled = restarting.has(selected);
  $('#reconnect-source').hidden = !captureNames[selected.kind] || (Boolean(selected.stream) && !configurable);
  $('#reconnect-source').textContent = selected.stream && configurable ? 'Configurar dispositivo' : 'Conectar fuente';
  $('#manual-avatar').hidden = selected.kind !== 'avatar';
  const layers = ordered($('#edit-format').value);
  $('#raise').disabled = selected === layers.at(-1);
  $('#lower').disabled = selected === layers[0];
}

$('#layer').addEventListener('submit', event => event.preventDefault());
$('#edit-format').addEventListener('change', () => {
  if (selected && !included(selected, $('#edit-format').value)) { clearSelection(); return; }
  renderSources();
});
$('#layer-scope').addEventListener('change', event => {
  const formats = scopeFormats(event.target.value);
  editLayout(() => { for (const format of layouts.keys()) selected.boxes[format].included = formats.includes(format); });
  const current = $('#edit-format');
  if (!formats.includes(current.value)) {
    const next = formats.find(isPresent);
    if (next) current.value = next;
    else selected = undefined;
  }
  renderSources();
});
for (const input of geometry) input.addEventListener('change', () => {
  const box = selectedBox();
  const { geometry: key } = input.dataset;
  if (input.value.length && Number.isFinite(input.valueAsNumber)) {
    editLayout(() => {
      if (key === 'w' || key === 'h') {
        box[key] = clamp(input.valueAsNumber, Number(input.min), 10000);
        delete box.content;
      } else box[key] = clamp(input.valueAsNumber, -10000, 10000);
    });
  }
  renderLayer();
});
for (const input of cropInputs) input.addEventListener('change', () => {
  const box = selectedBox();
  const canvas = layouts.get($('#edit-format').value).canvas;
  if (Number.isFinite(input.valueAsNumber)) {
    editLayout(() => trimByValue(box, sourcePlacement(box, canvas, selected.media), input.dataset.crop, input.valueAsNumber));
  }
  renderLayer();
});
$('#crop-mode').addEventListener('click', () => { cropMode = !cropMode; renderLayer(); });
$('#reset-crop').addEventListener('click', () => {
  const box = selectedBox();
  const canvas = layouts.get($('#edit-format').value).canvas;
  editLayout(() => resetCrop(box, sourcePlacement(box, canvas, selected.media)));
  renderLayer();
});
$('#fit').addEventListener('change', event => {
  const box = selectedBox();
  editLayout(() => {
    box.fit = event.target.value;
    delete box.content;
  });
  renderLayer();
});
const tickerDrafts = new WeakMap();
$('#ticker-text').oninput = event => {
  const scene = currentScene();
  if (!tickerDrafts.has(scene)) tickerDrafts.set(scene, new Map());
  tickerDrafts.get(scene).set(selected.id, event.target.value);
};
function editTicker(change) {
  if (selected?.kind !== 'ticker') return;
  editLayout(() => change(selectedBox()));
  ticker.sync(currentScene(), sources, streamTools.clock);
  renderLayer();
}
$('#ticker-apply').onclick = () => editTicker(() => {
  selected.text = $('#ticker-text').value.trim();
  tickerDrafts.get(currentScene())?.delete(selected.id);
});
$('#ticker-direction').onchange = event => editTicker(box => { box.tickerDirection = event.target.value; });
$('#ticker-speed').onchange = event => editTicker(box => { box.tickerSpeed = Number(event.target.value); });
$('#ticker-theme').onchange = event => editTicker(box => { box.tickerTheme = event.target.value; });
$('#ticker-pause').onclick = () => editTicker(box => { box.tickerPaused = !box.tickerPaused; });

let textBeforeEdit;
for (const [id, key] of [['title-align', 'titleAlign'], ['title-style', 'titleStyle']]) {
  $('#' + id).onchange = event => {
    if (selected?.kind === 'text') editLayout(() => { selectedBox()[key] = event.target.value; });
  };
}
$('#text-value').addEventListener('input', event => {
  if (!selected) return;
  if (!textBeforeEdit) textBeforeEdit = layoutState();
  selected.text = event.target.value;
  queueSave();
});
$('#text-value').addEventListener('blur', () => {
  if (textBeforeEdit) commitLayout(textBeforeEdit);
  textBeforeEdit = null;
});
$('#source-name').addEventListener('change', event => {
  editLayout(() => { selected.name = event.target.value.trim() || selected.name; });
  renderSources();
});
$('#reconnect-source').addEventListener('click', async () => {
  try {
    if (['device', 'audioinput'].includes(selected.kind)) await showDevices(selected.kind, selected);
    else if (selected.kind === 'avatar') await attachAvatar(selected, true);
    else await capture(selected.kind, selected);
  } catch (error) { feedback(error.message, true); }
});
$('#manual-avatar').addEventListener('click', () => void capture('avatar', selected).catch(error => feedback(error.message, true)));
$('#remove').addEventListener('click', () => removeSource(selected));
for (const [id, delta] of [['raise', 1], ['lower', -1]]) $(`#${id}`).addEventListener('click', () => {
  const format = $('#edit-format').value;
  reorder(selected, ordered(format).indexOf(selected) + delta, format);
});

function drawLayer(context, canvas, source, box, text, chat) {
  const x = box.x * canvas.width / 100;
  const y = box.y * canvas.height / 100;
  const w = box.w * canvas.width / 100;
  const h = box.h * canvas.height / 100;
  if (source.kind === 'chat') {
    chatWidget.draw(context, x, y, w, h, chat);
    return;
  }
  if (source.kind === 'followers') {
    followerAlerts.draw(context, x, y, w, h, chat);
    return;
  }
  if (isStreamTool(source.kind)) {
    streamTools.draw(chat.scene, source.kind, context, x, y, w, h);
    return;
  }
  if (source.kind === 'ticker') {
    ticker.draw(context, chat.scene, source.id, chat.format, box, streamTools.clock, x, y, w, h);
    return;
  }
  if (text !== undefined) {
    drawTitle(context, source, box, text, x, y, w, h);
    return;
  }
  const media = source.media;
  const placement = sourcePlacement(box, canvas, media);
  if (!placement || (media instanceof HTMLVideoElement && media.readyState < 2)) return;
  const width = media.videoWidth || media.naturalWidth;
  const height = media.videoHeight || media.naturalHeight;
  const crop = box.crop;
  const sx = width * crop.left / 100;
  const sy = height * crop.top / 100;
  const sw = width * (100 - crop.left - crop.right) / 100;
  const sh = height * (100 - crop.top - crop.bottom) / 100;
  const { area, visible } = placement;
  const dx = area.x * canvas.width / 100, dy = area.y * canvas.height / 100;
  const dw = area.w * canvas.width / 100, dh = area.h * canvas.height / 100;
  const effects = box.effects;
  const decorated = effects?.circle || effects?.frameId;
  if (!decorated && dx >= x && dy >= y && dx + dw <= x + w && dy + dh <= y + h) {
    context.drawImage(media, sx, sy, sw, sh, dx, dy, dw, dh);
    return;
  }
  context.save();
  try {
    context.beginPath();
    context.rect(x, y, w, h);
    context.clip();
    if (decorated) {
      drawMediaEffects(context, media, [sx, sy, sw, sh], [dx, dy, dw, dh], {
        x: visible.x * canvas.width / 100, y: visible.y * canvas.height / 100,
        w: visible.w * canvas.width / 100, h: visible.h * canvas.height / 100
      }, effects, frameImage(effects.frameId));
    } else context.drawImage(media, sx, sy, sw, sh, dx, dy, dw, dh);
  } finally { context.restore(); }
}

function drawPasteboard(layout, layers, chat) {
  const { canvas, pasteboard, pasteboardContext: context } = layout;
  if (!layers.length) {
    if (layout.pasteboardDrawn) {
      pasteboard.width = pasteboard.height = 1;
      layout.pasteboardPosition = null;
    }
    layout.pasteboardDrawn = false;
    return;
  }
  if (!layout.pasteboardPosition) {
    const area = pasteboard.getBoundingClientRect();
    const frame = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    pasteboard.width = Math.max(1, Math.round(area.width * ratio));
    pasteboard.height = Math.max(1, Math.round(area.height * ratio));
    layout.pasteboardPosition = [frame.width * ratio / canvas.width, 0, 0, frame.height * ratio / canvas.height,
      (frame.left - area.left) * ratio, (frame.top - area.top) * ratio];
  }
  context.clearRect(0, 0, pasteboard.width, pasteboard.height);
  context.save();
  context.setTransform(...layout.pasteboardPosition);
  for (const { source, box, text } of layers) drawLayer(context, canvas, source, box, text, chat);
  context.restore();
  layout.pasteboardDrawn = true;
}

function draw(layout, context = layout.context, showOverflow = true, programCanvas) {
  const { canvas } = context;
  const { format } = layout;
  if (programCanvas) context.drawImage(programCanvas, 0, 0, canvas.width, canvas.height);
  else {
    context.fillStyle = '#0b1010';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  const editing = isPresent(format) && !layout.program;
  const layers = layout.program?.layers ?? (editing ? ordered(format) : []);
  const overflow = showOverflow ? [] : null;
  const chat = { format, scene: layout.program?.scene ?? currentScene(), preview: !outputRunning(layout) && !cameraRunning(layout) && !verticalWindowOpen(layout),
    twitchOnly: Boolean(layout.session?.twitchChat ?? layout.starting?.twitchChat) };
  let directed = editing && !programCanvas && direction.active(format);
  if (directed) {
    context.save();
    try { direction.render(context, format, layers, chat); }
    catch (error) {
      direction.cancel();
      directed = false;
      context.fillStyle = '#0b1010';
      context.fillRect(0, 0, canvas.width, canvas.height);
      feedback('Se canceló el efecto: ' + error.message, true);
    } finally { context.restore(); }
  }
  for (const layer of layers) {
    const source = layer.source ?? layer;
    const box = layer.box ?? source.boxes[format];
    if (!box.visible || !isVisual(source)) continue;
    if (!programCanvas && !directed) drawLayer(context, canvas, source, box, layer.text, chat);
    if (overflow && editing && (box.x < 0 || box.y < 0 || box.x + box.w > 100 || box.y + box.h > 100)) {
      overflow.push({ source, box, text: layer.text });
    }
  }
  if (!programCanvas) layout.alertRect = (editing || layout.program) && streamTools.drawGoal(chat.scene, context, format);
  if (overflow) drawPasteboard(layout, overflow, chat);
}

function renderScenes() {
  $('#scenes').replaceChildren(...[...scenes.values()].map(scene => new Option(scene.name, scene.id, false, scene.id === sceneId)));
}

async function switchScene(id, fromCue = false) {
  if (!scenes.has(id) || switchingScene || outputsStarting()) return;
  const previous = currentScene();
  const scene = scenes.get(id);
  if (previous) {
    if (!fromCue) direction.cancel(true);
    direction.prepare(scene);
    previous.layers = snapshot();
    updatePrograms(previous, scene.outputs);
  }
  switchingScene = true;
  refreshHistory();
  updateSceneControls();
  updateOutputButtons();
  try {
    const next = scene.layers.map(data => {
      const source = liveSources.get(data.id) ?? {};
      Object.assign(source, structuredClone(data));
      if (source.media instanceof HTMLMediaElement) source.media.loop = Boolean(source.loop);
      liveSources.set(source.id, source);
      return source;
    });
    sources.splice(0, sources.length, ...next);
    sceneId = id;
    streamTools.activate(scene);
    backgroundMusic.activate(scene);
    syncMusic();
    selected = sources.at(-1);
    cropMode = false;
    const missing = next.filter(source => source.asset && !source.media);
    const loaded = await Promise.allSettled(missing.map(mediaElement));
    if (loaded.some(result => result.status === 'rejected')) feedback('Uno o más archivos de esta escena no se pudieron cargar.', true);
    renderScenes();
    refreshSceneOutputs();
    renderSources();
    for (const source of next) {
      if (source.kind === 'avatar' && !source.stream) void attachAvatar(source);
      if (!['device', 'audioinput'].includes(source.kind) || source.stream) continue;
      try { await restorePhysical(source); }
      catch (error) { feedback(`No se pudo reconectar ${source.name}: ${error.message}`, true); }
    }
    renderSources();
  } finally {
    direction.ready();
    switchingScene = false;
    refreshHistory();
    updateSceneControls();
    updateOutputButtons();
    queueSave();
  }
}

function updatePrograms(previous, outputs) {
  layouts.forEach(layout => {
    if (outputs[layout.format].enabled || !hasProgramOutput(layout)) layout.program = null;
    else if (previous.outputs[layout.format].enabled) holdProgram(layout, previous);
  });
}

$('#scenes').addEventListener('change', event => void switchScene(event.target.value));
for (const [button, operation, title] of [['#new-scene', 'new', 'Nueva escena'], ['#copy-scene', 'copy', 'Duplicar escena'],
  ['#rename-scene', 'rename', 'Configurar escena']]) $(button).addEventListener('click', () => {
  sceneOperation = operation;
  $('#scene-dialog-title').textContent = title;
  const name = scenes.get(sceneId).name;
  $('#scene-name').value = operation === 'new' ? '' : operation === 'copy' ? `${name} (copia)` : name;
  const outputs = operation === 'new' ? defaultOutputs() : currentScene().outputs;
  for (const format of layouts.keys()) $(`#scene-${format}`).checked = outputs[format].enabled;
  $('#scene-error').textContent = '';
  $('#scene-dialog').showModal();
  $('#scene-name').select();
});
$('#scene-cancel').addEventListener('click', () => $('#scene-dialog').close());
$('#scene-form').addEventListener('submit', async event => {
  event.preventDefault();
  const name = $('#scene-name').value.trim();
  if (!name) return;
  const previous = currentScene();
  const outputs = sceneOperation === 'new' ? defaultOutputs() : structuredClone(previous.outputs);
  for (const format of layouts.keys()) outputs[format].enabled = $(`#scene-${format}`).checked;
  if (!Object.values(outputs).some(output => output.enabled)) {
    $('#scene-error').textContent = 'Elige al menos un formato.';
    return;
  }
  $('#scene-dialog').close();
  if (sceneOperation === 'rename') {
    direction.cancel(true);
    updatePrograms(previous, outputs);
    previous.name = name;
    previous.outputs = outputs;
    renderScenes();
    refreshSceneOutputs();
    renderSources();
    queueSave();
    return;
  }
  const id = crypto.randomUUID();
  const copy = sceneOperation === 'copy';
  scenes.set(id, { id, name, outputs, layers: copy ? snapshot() : [],
    music: copy ? structuredClone(previous.music) : {}, streamTools: copy ? structuredClone(previous.streamTools) : {} });
  await switchScene(id);
});

// Keep a 30 fps clock while focus is on another window. Skip deadlines missed during a stall.
const framePeriod = 1000 / 30;
let nextFrame = performance.now() + framePeriod;
let previewTick = 0;
let previewRequest;

function openVerticalWindow(layout) {
  if (verticalWindowOpen(layout)) {
    layout.projector.window.focus();
    return;
  }
  const height = Math.floor(Math.min(layout.resolution.height / window.devicePixelRatio,
    screen.availHeight - 80, (screen.availWidth - 24) * 16 / 9) / 16) * 16;
  const width = height * 9 / 16;
  const popup = window.open('', 'MasterRecVerticalProgram', `popup,width=${width},height=${height}`);
  if (!popup) {
    feedback('Permite las ventanas emergentes de Broadcast para abrir la salida vertical.', true);
    return;
  }
  const doc = popup.document;
  doc.title = 'MasterRec · Ventana vertical';
  doc.documentElement.lang = 'es';
  doc.body.style.cssText = 'margin:0;background:#000;display:grid;place-items:center;min-height:100vh;overflow:hidden';
  const canvas = doc.createElement('canvas');
  canvas.style.cssText = 'display:block;width:min(100vw,56.25vh);height:min(100vh,177.7778vw)';
  canvas.setAttribute('aria-label', 'Salida vertical de MasterRec');
  doc.body.replaceChildren(canvas);
  const status = layout.element.querySelector('.window-size');
  function report() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.round(rect.width * popup.devicePixelRatio);
    const h = Math.round(rect.height * popup.devicePixelRatio);
    status.textContent = `Lienzo ${layout.resolution.width} × ${layout.resolution.height} · Imagen visible ≈ ${w} × ${h}` +
      (projector.rate ?? '') +
      (w < layout.resolution.width ? ' · Amplía la ventana o haz doble clic para pantalla completa.' : '');
  }
  const projector = { window: popup, context: canvas.getContext('2d', { alpha: false }), report,
    since: performance.now(), frames: 0 };
  layout.projector = projector;
  popup.addEventListener('resize', report);
  canvas.ondblclick = async () => {
    try {
      if (doc.fullscreenElement) await doc.exitFullscreen();
      else await doc.documentElement.requestFullscreen();
    } catch { feedback('No se pudo cambiar la pantalla completa de la ventana vertical.', true); }
  };
  report();
  layout.windowButton.setAttribute('aria-pressed', 'true');
  popup.addEventListener('pagehide', () => {
    if (layout.projector !== projector) return;
    layout.projector = null;
    status.textContent = '';
    if (!hasProgramOutput(layout)) layout.program = null;
    layout.windowButton.setAttribute('aria-pressed', 'false');
  }, { once: true });
  popup.focus();
}

function paintVerticalWindow(layout, program) {
  const projector = layout.projector;
  if (!projector || projector.window.closed) return;
  const { context } = projector;
  const { canvas } = context;
  if (canvas.width !== layout.resolution.width || canvas.height !== layout.resolution.height) {
    canvas.width = layout.resolution.width;
    canvas.height = layout.resolution.height;
  }
  if (program) context.drawImage(program, 0, 0, canvas.width, canvas.height);
  else draw(layout, context, false);
  projector.frames++;
  const now = performance.now();
  if (now - projector.since >= 2000) {
    projector.rate = ` · Composición ${Math.round(projector.frames * 1000 / (now - projector.since))} fps`;
    projector.frames = 0;
    projector.since = now;
    projector.report();
  }
}

// Only shrink the editor's copy. Program, projector and recording keep their native pixels.
function sizePreview(layout, copying) {
  const { canvas, resolution, previewWidth } = layout;
  const step = layout.format === 'horizontal' ? 16 : 9;
  const width = copying && previewWidth
    ? Math.min(resolution.width, Math.ceil(previewWidth * window.devicePixelRatio / step) * step)
    : resolution.width;
  if (canvas.width === width) return;
  canvas.width = width;
  canvas.height = Math.round(width * resolution.height / resolution.width);
  layout.pasteboardPosition = null;
}

function paintAlertHandle(layout) {
  const { alertHandle: handle, alertRect: rect } = layout;
  if (!rect || layout.program || rect.scene !== currentScene()) {
    if (!handle.hidden) handle.hidden = true;
    return;
  }
  const previous = layout.handleRect;
  if (!handle.hidden && previous?.phase === rect.phase && previous.left === rect.left && previous.top === rect.top &&
      previous.width === rect.width && previous.height === rect.height) return;
  layout.handleRect = rect;
  handle.hidden = false;
  handle.dataset.phase = rect.phase;
  handle.title = rect.phase === 'compact' ? 'Arrastra la alerta minimizada' : 'Arrastra la alerta ampliada';
  for (const key of ['left', 'top', 'width', 'height']) handle.style[key] = rect[key] * 100 + '%';
}

function paintPreviews() {
  previewRequest = undefined;
  for (const layout of layouts.values()) {
    if (!isPresent(layout.format) && !hasProgramOutput(layout)) continue;
    const canvas = verticalWindowOpen(layout) ? layout.projector.context.canvas :
      layout.session?.context.canvas ?? layout.cameraSession?.context.canvas;
    sizePreview(layout, !!canvas);
    draw(layout, layout.context, true, canvas);
    paintAlertHandle(layout);
  }
}

function markFrame(session) {
  const now = performance.now();
  if (session.lastFrame !== undefined) {
    const gap = Math.round(now - session.lastFrame);
    session.maxFrameGap = Math.max(session.maxFrameGap ?? 0, gap);
    session.recentFrameGap = Math.max(session.recentFrameGap ?? 0, gap);
  }
  session.lastFrame = now;
}

function drawFrame() {
  try { direction.tick(performance.now()); }
  catch (error) {
    direction.cancel();
    feedback('Se interrumpió la secuencia: ' + error.message, true);
  }
  const vertical = layouts.get('vertical');
  const horizontal = layouts.get('horizontal');
  const cameraActive = Boolean(vertical.cameraSession && !vertical.cameraSession.stopping);
  const programActive = hasProgramOutput(vertical) || hasProgramOutput(horizontal);
  for (const layout of cameraActive || verticalWindowOpen(vertical) ? [vertical, horizontal] : [horizontal, vertical]) {
    const output = layout.session;
    const camera = layout.cameraSession;
    const program = output && !output.stopping ? output.context : null;
    // Compose once at the largest active size, even for a 720p stream with a 1080p window.
    const cameraCanvas = camera && !camera.stopping ? camera.context.canvas : null;
    const windowFirst = verticalWindowOpen(layout) &&
      layout.resolution.width > (program?.canvas.width ?? cameraCanvas?.width ?? 0);
    if (windowFirst) paintVerticalWindow(layout);
    const master = windowFirst ? layout.projector.context : program;
    if (program && windowFirst) program.drawImage(master.canvas, 0, 0, program.canvas.width, program.canvas.height);
    else if (program) draw(layout, program, false);
    if (camera && !camera.stopping) {
      if (master) {
        const { width, height } = camera.context.canvas;
        camera.context.drawImage(master.canvas, 0, 0, width, height);
      } else draw(layout, camera.context, false);
      markFrame(camera);
      if (camera.fastCamera) {
        if (camera.queued < 512 * 1024) {
          try { camera.fastCamera.encode(camera.context.canvas); }
          catch (error) { failOutput(layout, camera, error.message, true); }
        }
      } else camera.requestFrame?.();
    }
    if (program) {
      markFrame(output);
      output.requestFrame?.();
    }
    if (!windowFirst) paintVerticalWindow(layout, program?.canvas ?? cameraCanvas);
  }
  previewTick = (previewTick + 1) % 3;
  if (!document.hidden && (!programActive || previewTick === 0) && previewRequest === undefined) {
    previewRequest = requestAnimationFrame(paintPreviews);
  }
  const now = performance.now();
  // A slightly late frame can resume immediately. Never accumulate catch-up work.
  nextFrame = Math.max(nextFrame + framePeriod, now);
  setTimeout(drawFrame, Math.max(1, nextFrame - now));
}
setTimeout(drawFrame, framePeriod);

function failOutput(layout, session, error, camera) {
  session.error = error || 'Falló la captura de la composición.';
  void endOutput(layout, camera);
}

function sendOutputChunk(layout, session, data, camera) {
  if (!data.size || session.error) return;
  session.queued += data.size;
  if (session.queued > 24 * 1024 * 1024) {
    session.inputBacklog = true;
    failOutput(layout, session, 'El codificador dejó de recibir video local a tiempo. Abre Ver registro para consultar el motivo.', camera);
    return;
  }
  session.sending = session.sending.then(async () => {
    // Keep a large MediaRecorder fragment within the HTTP body limit.
    const block = 2 * 1024 * 1024;
    for (let start = 0; !session.error && start < data.size; start += block) {
      const part = data.size <= block ? data : data.slice(start, start + block);
      await request(`output/${session.id}/chunk?seq=${session.sequence++}`, 'POST', part);
    }
  }).catch(error => failOutput(layout, session, error.message, camera)).finally(() => { session.queued -= data.size; });
}

async function beginOutput(layout, starting, camera = false) {
  let stream;
  let recorder;
  let output;
  let context;
  let fastCamera;
  const mode = camera ? 'camera' : layout.mode.value;
  const slot = camera ? 'cameraSession' : 'session';
  const settings = currentScene().outputs[layout.format];
  if (!visibleVideo(layout)) {
    throw new Error('Agrega o conecta una fuente de video visible.');
  }
  try {
    const destinations = ['stream', 'both'].includes(mode) ? await streamDestinations.resolve(settings.destinations) : [];
    if (starting.cancelled) return;
    starting.twitchChat = destinations.some(destination => destination.platform === 'twitch');
    const lowerStreamResolution = destinations.length > 0 && settings.streamQuality === '720';
    const videoQuality = camera || (mode === 'stream' && lowerStreamResolution) ? 720 : Number(layout.quality.value);
    const longSide = videoQuality === 720 ? 1280 : 1920;
    const cameraMime = 'video/mp4;codecs=avc1';
    const cameraMp4 = camera && MediaRecorder.isTypeSupported(cameraMime);
    const canvas = document.createElement('canvas');
    canvas.width = layout.format === 'vertical' ? videoQuality : longSide;
    canvas.height = layout.format === 'vertical' ? longSide : videoQuality;
    context = canvas.getContext('2d', { alpha: false });
    draw(layout, context, false);
    if (camera) {
      const createEncoder = cameraMp4 ? null : await createCameraEncoder();
      if (starting.cancelled) return;
      if (createEncoder) {
        let session;
        let startupError;
        try {
          fastCamera = createEncoder(chunk => {
            if (!session) return;
            const bytes = new Uint8Array(chunk.byteLength);
            chunk.copyTo(bytes);
            sendOutputChunk(layout, session, new Blob([bytes]), true);
          }, error => {
            if (session) failOutput(layout, session, error.message, true);
            else startupError = error;
          });
        } catch { fastCamera = null; }
        if (fastCamera) {
          output = await request('output', 'POST', { format: layout.format, quality: 720, record: false, camera: true, cameraH264: true });
          if (startupError) throw startupError;
          session = { ...output, mode, context, fastCamera, names: [], queued: 0, sequence: 0, sending: Promise.resolve() };
          layout[slot] = session;
          return;
        }
      }
    }
    stream = canvas.captureStream(0);
    let [videoTrack] = stream.getVideoTracks();
    if (typeof videoTrack.requestFrame !== 'function') {
      videoTrack.stop();
      stream = canvas.captureStream(30);
      [videoTrack] = stream.getVideoTracks();
    }
    if (!camera) stream.addTrack(layout.audioOutput.stream.getAudioTracks()[0].clone());
    const videoBitsPerSecond = videoQuality === 1080 ? 14_000_000 : 7_000_000;
    const useMp4 = cameraMp4 || (!camera && MediaRecorder.isTypeSupported(avcCaptureMime));
    if (useMp4) {
      try {
        recorder = new MediaRecorder(stream, { mimeType: camera ? cameraMime : avcCaptureMime, videoBitsPerSecond, videoKeyFrameIntervalDuration: 1000 });
      } catch {}
    }
    const input = recorder ? 'mp4' : 'webm';
    recorder ??= new MediaRecorder(stream, { mimeType: camera ? 'video/webm;codecs=vp8' : mimeType, videoBitsPerSecond });
    output = await request('output', 'POST', { format: layout.format, quality: videoQuality, record: ['record', 'both'].includes(mode), camera,
      streamQuality: lowerStreamResolution ? 720 : undefined,
      streamBitrate: destinations.length && settings.streamBitrate ? Number(settings.streamBitrate) : undefined,
      input,
      targets: destinations.map(destination => destination.url),
      platforms: destinations.map(destination => destination.platform) });
    const session = { ...output, mode, recorder, stream, context, requestFrame: videoTrack.requestFrame?.bind(videoTrack),
      twitchChat: starting.twitchChat,
      names: destinations.map(destination => destination.name), queued: 0, sequence: 0, sending: Promise.resolve() };
    layout[slot] = session;
    session.stopped = new Promise(done => recorder.addEventListener('stop', done, { once: true }));
    recorder.addEventListener('dataavailable', ({ data }) => sendOutputChunk(layout, session, data, camera));
    recorder.addEventListener('error', event => failOutput(layout, session, event.error?.message, camera));
    recorder.start(camera ? 80 : 300);
    if (!camera) {
      for (const input of [layout.mode, layout.quality, layout.streamQuality, layout.streamBitrate]) input.disabled = true;
      streamDestinations.render(layout, settings, true);
      layout.stop.hidden = false;
    }
  } catch (error) {
    fastCamera?.close();
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    stream?.getTracks().forEach(track => track.stop());
    if (output) await request(`output/${output.id}/stop`, 'POST').catch(() => {});
    layout[slot] = null;
    throw error;
  }
}

async function endOutput(layout, camera = false) {
  const slot = camera ? 'cameraSession' : 'session';
  const session = layout[slot];
  if (!session || session.stopping) return;
  session.stopping = true;
  if (!camera) layout.stop.disabled = true;
  outputStatus(layout, camera ? 'Deteniendo cámara…' : 'Finalizando…', '', camera);
  updateOutputButtons();
  try {
    await drainOutput(session);
    const result = await request(`output/${session.id}/stop`, 'POST', {
      maxFrameGap: session.maxFrameGap, inputBacklog: session.inputBacklog
    });
    if (session.error || result.state !== 'finished') throw new Error(session.error || result.message || 'Salida interrumpida.');
    const failed = result.failedTargets?.map(index => session.names[index]).filter(Boolean) ?? [];
    const completion = result.file ? `Guardado: ${result.file}` :
      session.mode === 'camera' ? 'Cámara virtual detenida.' : 'Transmisión finalizada.';
    outputStatus(layout, failed.length ? `${completion} · Fallaron: ${failed.join(', ')}.` : completion, failed.length ? 'failed' : '', camera);
  } catch (error) {
    outputStatus(layout, error.message, 'failed', camera);
  } finally {
    session.stream?.getTracks().forEach(track => track.stop());
    session.fastCamera?.close();
    layout[slot] = null;
    if (!hasProgramOutput(layout)) layout.program = null;
    if (!camera) {
      layout.stop.hidden = true;
      layout.stop.disabled = false;
    }
    syncOutput(layout, true);
    applyVolume();
    updateOutputButtons();
  }
}

async function drainOutput(session) {
  let timer;
  try {
    await Promise.race([(async () => {
      if (session.recorder && session.recorder.state !== 'inactive') session.recorder.stop();
      await session.stopped;
      await session.fastCamera?.flush();
      await session.sending;
    })(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('La captura no respondió al detenerla. Se cerró esta salida.')), 6500);
    })]);
  } catch (error) {
    session.error ??= error.message;
  } finally {
    clearTimeout(timer);
  }
}

function stopOutput(layout, camera = false) {
  const starting = camera ? layout.cameraStarting : layout.starting;
  if (starting) {
    if (starting.cancelled) return;
    starting.cancelled = true;
    outputStatus(layout, 'Cancelando inicio…', '', camera);
    updateOutputButtons();
  } else void endOutput(layout, camera);
}

function toggleCamera(layout) {
  if (cameraRunning(layout)) return stopOutput(layout, true);
  if (!canStartVideo(layout)) return;
  layout.cameraStarting = { cancelled: false };
  outputStatus(layout, 'Iniciando cámara…', '', true);
  updateSceneControls();
  updateOutputButtons();
  void startFormat(layout, undefined, true);
}

function startOutputs(outputs) {
  feedback('');
  const requested = new Set();
  for (const layout of outputs) {
    const settings = currentScene().outputs[layout.format];
    if (!['stream', 'both'].includes(settings.mode)) continue;
    for (const id of settings.destinations) {
      if (requested.has(id)) {
        feedback('Para sacar ambos formatos a la misma plataforma, selecciona un destino con una clave diferente en cada formato.', true);
        return;
      }
      requested.add(id);
    }
  }
  for (const layout of outputs) {
    layout.starting = { cancelled: false };
    syncOutput(layout, true);
    outputStatus(layout, 'Iniciando…');
  }
  updateSceneControls();
  updateOutputButtons();
  const audioReady = ensureAudio();
  void Promise.all(outputs.map(layout => startFormat(layout, audioReady))).then(() => {
    const started = outputs.filter(layout => layout.session && !layout.session.stopping);
    direction.fire('start', new Set(started.map(layout => layout.format)));
  });
}

async function startFormat(layout, audioReady, camera = false) {
  const slot = camera ? 'cameraStarting' : 'starting';
  const starting = layout[slot];
  try {
    await audioReady;
    if (!starting.cancelled) await beginOutput(layout, starting, camera);
  } catch (error) {
    if (!starting.cancelled) outputStatus(layout, error.message, 'failed', camera);
  } finally {
    layout[slot] = null;
    if (starting.cancelled) {
      if (camera ? layout.cameraSession : layout.session) void endOutput(layout, camera);
      else outputStatus(layout, 'Inicio cancelado.', '', camera);
    }
    syncOutput(layout, true);
    updateSceneControls();
    updateOutputButtons();
  }
}

for (const button of outputButtons) {
  button.addEventListener('click', () => {
    const action = outputAction(button);
    if (!action.enabled) return;
    if (action.stopping) action.stop.forEach(layout => stopOutput(layout));
    else startOutputs(action.start);
  });
}

function pollOutput(layout, camera = false) {
  const slot = camera ? 'cameraSession' : 'session';
  const session = layout[slot];
  if (!session || session.stopping || session.polling) return;
  session.polling = true;
  void request(`output/${session.id}`).then(result => {
    if (layout[slot] !== session || session.stopping) return;
    if (result.state === 'active') {
      const failed = result.failedTargets?.map(index => session.names[index]).filter(Boolean) ?? [];
      const active = failed.length === session.names.length && session.mode === 'both' ? 'Grabando' :
        { record: 'Grabando', stream: 'Transmitiendo', both: 'Grabando y transmitiendo', camera: 'OBS Virtual Camera activa' }[session.mode];
      const details = [active];
      if (result.streamQuality) details.push(`${result.streamQuality}p30`);
      if (session.mode === 'both') {
        if (Number.isFinite(result.fps)) details.push(`Archivo: ${result.fps} fps`);
        if (failed.length < session.names.length) details.push(Number.isFinite(result.streamFps)
          ? `Codificador del directo: ${result.streamFps} fps sin duplicar` : 'Midiendo fps del directo…');
      } else if (camera && Number.isFinite(result.cameraFps)) details.push(`${result.cameraFps} fps sin repetir`);
      else if (Number.isFinite(result.fps)) details.push(`${result.fps} fps ${camera ? 'entregados' : 'sin duplicar'}`);
      if (result.uploadKbps && failed.length < session.names.length) details.push(`~${(result.uploadKbps / 1000).toLocaleString('es', { maximumFractionDigits: 1 })} Mb/s de subida`);
      if (result.deliveryBlocked) details.push('Cola local del directo llena. La grabación continúa');
      else if (result.buffering) details.push('Recuperando el ritmo del directo. La grabación continúa');
      if (session.recentFrameGap >= 100) details.push(`Pausa al componer: ${session.recentFrameGap} ms`);
      session.recentFrameGap = 0;
      if (failed.length) details.push(`Fallaron: ${failed.join(', ')}`);
      if (result.reconnecting) details.push('Intentando reconectar un destino');
      else if (result.congested) details.push('Hubo congestión en un destino');
      outputStatus(layout, details.join(' · '), failed.length || result.congested || result.reconnecting ? 'failed' : 'active', camera);
    } else if (result.state === 'failed') {
      session.error = result.message;
      void endOutput(layout, camera);
    }
  }).catch(() => {}).finally(() => { session.polling = false; });
}

setInterval(() => {
  for (const layout of layouts.values()) pollOutput(layout);
  pollOutput(layouts.get('vertical'), true);
}, 1800);

window.addEventListener('beforeunload', event => {
  clearTimeout(saveTimer);
  saveNow();
  if ([...layouts.values()].some(layout => outputRunning(layout) || cameraRunning(layout))) event.preventDefault();
});
window.addEventListener('pagehide', () => {
  saveNow();
  layouts.get('vertical').projector?.window.close();
});

let initialScene;
try {
  const [project, media] = await Promise.all([loadProject(), loadMedia()]);
  initialScene = project?.sceneId;
  microphoneEnabled = project?.microphoneEnabled ?? true;
  for (const asset of media) library.set(asset.id, asset);
  const legacyMusicScene = project?.scenes?.find(scene => scene.id === initialScene) ?? project?.scenes?.[0];
  for (const scene of project?.scenes ?? []) {
    scene.outputs ??= defaultOutputs();
    scene.music ??= scene === legacyMusicScene ? structuredClone(project.music ?? {}) : {};
    scene.streamTools ??= structuredClone(project.streamTools ?? {});
    if (scene.outputs.vertical?.mode === 'camera') scene.outputs.vertical.mode = 'off';
    scenes.set(scene.id, scene);
  }
  streamDestinations.restore(project?.destinations);
  streamDestinations.migrate(scenes.values());
  void chatWidget.restore(project?.chat);
  tts.restore(project?.tts);
  soundboard.restore(project?.sounds);
  direction.restore(project?.direction);
  restored = true;
} catch (error) {
  soundboard.restore();
  direction.restore();
  feedback(`No pude cargar el proyecto local: ${error.message}`, true);
}
if (!scenes.size) {
  const id = crypto.randomUUID();
  scenes.set(id, { id, name: 'Principal', outputs: defaultOutputs(), layers: [] });
}
await switchScene(scenes.has(initialScene) ? initialScene : scenes.keys().next().value);
if (microphoneEnabled) void startMic();

try {
  const info = await request('info');
  for (const button of appButtons) button.disabled = !info.canLaunchApps;
  const appStatus = $('#app-status');
  appStatus.textContent = info.canLaunchApps ? '' : info.canLaunchApps === false ?
    'Estos accesos requieren Windows.' : 'Broadcast sigue usando un servidor anterior. Cierra la consola de Broadcast y vuelve a abrir Start Broadcast.cmd.';
  $('#recordings').textContent = `Grabaciones: ${info.recordings}`;
  engineReady = info.available && typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mimeType);
  $('#engine').textContent = !info.available ? 'FFmpeg no disponible' : engineReady ? (info.encoder ?? 'FFmpeg listo') : 'Abre Broadcast en Chrome o Edge';
} catch (error) {
  $('#engine').textContent = 'Servidor no disponible';
  $('#app-status').textContent = 'No pude comprobar los accesos. Recarga Broadcast para restablecer la sesión.';
  feedback(error.message, true);
}
updateOutputButtons();
