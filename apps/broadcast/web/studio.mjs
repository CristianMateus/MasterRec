import { bounded, reopenCapture, resolveInput, stopTracks } from './capture-restart.mjs';
import { trimButton, trimMedia } from './audio-trim.mjs';
import { plannedUpload } from './stream-rate.mjs';
import { createTicker } from './ticker.mjs';
import { drawHandle, handleText } from './social-handle.mjs';
import { createSongBars, createSongCard } from './song-bars.mjs';
import { createSongRequests } from './song-requests.mjs';
import { createLiveGoals } from './live-goals.mjs';
import { drawTitle } from './titles.mjs';
import { createAlertSound } from './wheel-sound.mjs';
import { setupPeaks, trackPeak, updatePeaks } from './audio-peaks.mjs';
import { audioWave } from './audio-wave.mjs';
import { createDirection } from './direction.mjs';
import { setupSceneManager } from './scene-manager.mjs';
import { confirmAction, notifyUser } from './dialogs.mjs';
import { createEpisodes, drawSegmentTitle } from './episodes.mjs';
import { createProgramContent } from './episode-content.mjs';
import { createEpisodeEditor } from './episode-editor.mjs';
import { introPreview, introSettings } from './potaje-news.mjs';
import { createIntros, introEditor } from './intro-playback.mjs';
import { liveMonitor, readerButtons } from './live-monitor.mjs';
import { createTikTokChat } from './tiktok-chat.mjs';
import { diagnostics } from './diagnostics.mjs';
import { deviceFrames } from './device-frames.mjs';
import { localRecorder, prepareRecorder, directRecordingSource } from './local-recorder.mjs';
import { clipStandby, clipWatch } from './clip-watch.mjs';
import { createVoice } from './voice.mjs';
import { prepareImport, normalizeVideo, videoExtensions } from './local-video.mjs';
import { createMultimedia } from './multimedia.mjs';
import { displayVideo, captureBitrate, programFps, framePeriod, previewStride, previewDue, projectorDeadline } from './video-profile.mjs';
import { addMedia, loadMedia, loadProject, saveProject, loadPreviousEpisodes } from './project-store.mjs';
import { createSoundboard } from './soundboard.mjs';
import { connectAvatar, createAvatarControls } from './avatar-link.mjs';
import { createPlaza, normalizePlazaWalk, resolveWalk } from './avatar-plaza.mjs';
import { createPlazaEditor } from './plaza-editor.mjs';
import { createStreamDestinations } from './stream-destinations.mjs';
import { createChatWidget, fitText } from './chat-widget.mjs';
import { createSpokenChat } from './spoken-chat.mjs';
import { createFollowerAlerts, alertFormats, loadRemoteAvatar } from './follower-alerts.mjs';
import { neonDefaults, neonEditor, drawNeon } from '../../neon-sign.mjs';
import { createCoinJar } from './coin-jar.mjs';
import { normalizeGift } from './tiktok-comment.mjs';
import { createStreamTools, isStreamTool, streamToolLabel } from './stream-tools.mjs';
import { createTextToSpeech } from './text-to-speech.mjs';
import { createCameraEncoder } from './camera-frames.mjs';
import { startGpuWindow } from './gpu-window.mjs';
import { createBackgroundMusic } from './background-music.mjs';
import { dragPicture, emptyCrop, resetCrop, sourcePlacement, trimByValue } from './transforms.mjs';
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
const devicesInProgram = deviceFrames();
const sources = [];
const appButtons = document.querySelectorAll('[data-launch]');
const captureNames = { screen: 'Pantalla o ventana', avatar: 'Avatar Capture', broll: 'Salida B-roll', device: 'Dispositivo de video', audioinput: 'Entrada de audio' };
const mimeType = 'video/webm;codecs=vp8,opus';
const avcCaptureMime = 'video/mp4;codecs=avc1,mp4a.40.2';
const library = new Map();
const liveSources = new Map();
const avatarControls = createAvatarControls();
const plaza = createPlaza({ loadPhoto: url => loadRemoteAvatar(request, url, 'tiktok') });
const ticker = createTicker();
const restarting = new Set();
const restartMessages = new WeakMap();
const scenes = new Map();
const sceneTrash = new Map();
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
let mixReady;
const peakLimit = $('#peak-limit');
let peakThreshold = -3;
setupPeaks($('#audio-peaks'), () => peakThreshold, () => mixReady);
peakLimit.onchange = () => {
  peakLimit.value = Number.isFinite(peakLimit.valueAsNumber) ? clamp(peakLimit.valueAsNumber, -60, -.1).toFixed(1) : -3;
  peakThreshold = Number(peakLimit.value);
  queueSave();
};
let mix;
let microphone;
const desktop = { kind: 'desktop', name: 'Escritorio', level: 70, audible: false, monitor: false };
// Remember only previously matched scene inputs for this session so turning off
// the primary mic cannot unexpectedly unmute a dry copy of the same device.
const sharedMics = new WeakMap();
function sharedMicrophone(source) {
  if (source.master || !source.audioDevice) return false;
  if (microphone) {
    if (source.audioDevice !== microphone.audioDevice) {
      sharedMics.delete(source);
      return false;
    }
    sharedMics.set(source, source.audioDevice);
  }
  return sharedMics.get(source) === source.audioDevice;
}
let microphoneEnabled = true;
let engineReady = false;
const outputButtons = document.querySelectorAll('[data-output]');
const recDelay = $('#rec-delay');
try { recDelay.checked = localStorage.getItem('masterrec-rec-delay') !== 'off'; } catch {}
recDelay.onchange = () => {
  try { localStorage.setItem('masterrec-rec-delay', recDelay.checked ? 'on' : 'off'); } catch {}
};
const records = mode => mode === 'record' || mode === 'both';
const sceneControls = ['#scenes', '#new-scene', '#copy-scene', '#rename-scene', '#delete-scene', '#manage-scenes', '#open-sources'].map($);

async function request(path, method = 'GET', body, signal) {
  const keepalive = path === 'tab-focus' && body?.action === 'release';
  const headers = { 'x-masterrec-token': token };
  if (body !== undefined && !(body instanceof Blob) && !ArrayBuffer.isView(body)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const timeout = AbortSignal.timeout(path.startsWith('diagnostics/') ? 210000 : path === 'recording-folder' ? 125000 : path === 'video-compatible' ? 1800000 :
    path === 'tts' && method === 'POST' ? 35000 : 20000);
  const response = await fetch(`/api/${path}`, { method, headers, body, keepalive, signal: signal ? AbortSignal.any([timeout, signal]) : timeout });
  if (response.status === 204) return;
  if (response.ok && path === 'video-compatible') return response.blob();
  if (response.ok && response.headers.get('content-type') === 'audio/wav') return response.arrayBuffer();
  if (response.ok && response.headers.get('content-type')?.startsWith('image/')) return response.blob();
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.message), { status: response.status });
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
const clipRunning = layout => Boolean(layout.clipStarting || layout.clipSession);
const anyCapture = layout => outputRunning(layout) || cameraRunning(layout) || clipRunning(layout);
const verticalWindowOpen = layout => Boolean(layout.projector && !layout.projector.window?.closed);
const hasProgramOutput = layout => Boolean(layout.session || layout.clipSession || layout.cameraSession || verticalWindowOpen(layout));
const voice = createVoice({ save:queueSave, busy:() => [...layouts.values()].some(l => anyCapture(l) || verticalWindowOpen(l)) });
const outputsStarting = () => [...layouts.values()].some(layout => layout.starting || layout.cameraStarting || layout.clipStarting);
const visibleVideo = layout => ordered(layout.format).some(source =>
  source.boxes[layout.format].visible && (source.kind !== 'social' || source.text) &&
  (isCanvasWidget(source.kind) || (isVisual(source) && source.media)));

function canStartOutput(layout) {
  return canStartVideo(layout) && layout.mode.value !== 'off' && !(clipRunning(layout) && records(layout.mode.value));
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
  if (stopping && outputs.every(item => item.starting?.countdown)) {
    return { start, stop, stopping, enabled, text: 'Cancelar ' + label };
  }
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
  if (layouts.get('vertical')?.projector) syncDualStandby();
  updateUploadEstimate();
  updateCaptureButton();
  voice.controls();
  $('#follower-test').disabled = [...layouts.values()].some(anyCapture);
  $('#gift-test').disabled = [...layouts.values()].some(layout => anyCapture(layout) || verticalWindowOpen(layout));
  for (const layout of layouts.values()) {
    const clip = layout.clipSession;
    const recording = records(layout.session?.mode) || (layout.starting && records(layout.mode.value));
    layout.clipStart.hidden = Boolean(recording || clipRunning(layout));
    layout.clipStart.disabled = !canStartClip(layout);
    layout.clipStop.hidden = !clip;
    layout.clipStop.disabled = Boolean(clip?.stopping);
    layout.element.querySelector('.rec-badge').hidden = !(clip && !clip.stopping) &&
      !(records(layout.session?.mode) && !layout.session.stopping);
  }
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
  vertical.element.querySelector('.external-audio').hidden = !active && !verticalWindowOpen(vertical);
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
const plazaKey = (scene, source) => scene.id + ':' + source.id;

function plazaPicture(box, canvas, media) {
  const visible = sourcePlacement(box, canvas, media)?.visible;
  if (!visible) return;
  const x = Math.max(0, visible.x), y = Math.max(0, visible.y);
  const w = Math.min(100, visible.x + visible.w) - x;
  const h = Math.min(100, visible.y + visible.h) - y;
  if (w > 0 && h > 0) return { x, y, w, h };
}

function plazaTarget() {
  const format = $('#edit-format').value;
  const layout = layouts.get(format);
  const scene = currentScene();
  if (!scene || !layout || layout.program || !isPresent(format)) return null;
  const source = ordered(format).findLast(item => item.kind === 'avatar' && item.boxes[format].visible);
  const box = source?.boxes[format];
  const rect = box && plazaPicture(box, layout.canvas, source.media);
  if (!rect) return null;
  return { key: plazaKey(scene, source) + ':' + format, format, canvas: layout.canvas, rect, walk: box.plazaWalk, box,
    anchors: avatarControls.anchors(source), raw: sourcePlacement(box, layout.canvas, source.media).raw };
}

const plazaEditor = createPlazaEditor({
  getTarget: plazaTarget,
  save(walk) {
    const target = plazaTarget();
    if (!target) return;
    const normalized = normalizePlazaWalk(walk);
    editLayout(() => {
      if (normalized) target.box.plazaWalk = normalized;
      else delete target.box.plazaWalk;
    });
  }
});

function plazaPrograms() {
  const result = {};
  for (const [format, layout] of layouts) {
    const scene = layout.program?.scene ?? currentScene();
    if (!scene || (!layout.program && !isPresent(format))) continue;
    const layers = layout.program?.layers ?? sources;
    let top;
    for (const layer of layers) {
      const source = layer.source ?? layer;
      const box = layer.box ?? source.boxes[format];
      if (source.kind !== 'avatar' || !(source.media?.readyState >= 2) ||
          !box?.visible || box.included === false) continue;
      if (!top || box.order >= top.box.order) top = { source, box };
    }
    if (top?.box.plazaWalk) {
      const { source, box } = top;
      const sourceWalk = box.plazaWalk;
      let walk = sourceWalk;
      if (walk.follow || walk.pets) {
        walk = resolveWalk(walk, avatarControls.anchors(source),
          sourcePlacement(box, layout.canvas, source.media)?.raw, plazaPicture(box, layout.canvas, source.media));
      }
      result[format] = { key: plazaKey(scene, source), sourceWalk, walk };
    }
  }
  return result;
}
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
  layout.program = { scene, name: scene.name, content: programContent.active(), title: episodes.title(scene), layers: ordered(layout.format).map(source => ({ source,
    box: structuredClone(source.boxes[layout.format]), text: source.text, level: source.level, audible: source.audible,
    monitor: source.monitor, monitorLevel: source.monitorLevel })) };
}

function refreshSceneOutputs() {
  const select = $('#edit-format');
  for (const option of select.options) option.disabled = !isPresent(option.value);
  if (!isPresent(select.value)) select.value = [...select.options].find(option => !option.disabled).value;
  layouts.forEach(syncOutput);
  applyVolume();
}

function snapshot() {
  return sources.map(({ id, name, kind, asset, text, devices, boxes, level, audible, monitor, monitorLevel, loop, trim, playlist, presenter }) =>
    structuredClone({ id, name, kind, asset, text, devices, boxes, level, audible, monitor, monitorLevel, loop, trim, playlist, presenter }));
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
  void saveProject({ sceneId, scenes: [...scenes.values()], sceneTrash:[...sceneTrash.values()], sounds: soundboard.serialize(), destinations: streamDestinations.serialize(),
    episodes: episodes.serialize(), direction: direction.serialize(), chat: chatWidget.serialize(), tts: tts.serialize(), microphoneEnabled,
    songLines: Number(songLines.value), songCaption: songCaption.value, songPlacement: placement.value,
    songLayout: songLayout.value, songContent: songContent.value, songRequests: songRequests.serialize(), songRequestsChat: songRequests.chatEnabled, giftSound: giftSound.serialize(), followerSound: followerSound.serialize(),
    goals: liveGoals.serialize().filter(g => g.scene === null || scenes.has(g.scene) || sceneTrash.has(g.scene)),
    voice:voice.serialize(), peakLimit:peakThreshold, desktopLevel: desktop.level, newsSubtitle: newsSubtitle.value })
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

const soundboard = createSoundboard({ request, getAudio, library, save: queueSave, avatarControls });
const spokenChat = createSpokenChat(request);
const tts = createTextToSpeech({ request, getAudio, save: queueSave, onSpoken: spokenChat.push });
const liveGoals = createLiveGoals({ scene:currentScene, save:queueSave, tts, avatar:avatarControls, sounds:soundboard });
const followerAlerts = createFollowerAlerts({ request });
const inspectNeon = neonEditor($('#neon-options'), patch => {
  if (selected?.kind === 'neon') editLayout(() => {
    const box = selectedBox();
    box.neon = { ...neonDefaults, ...box.neon, ...patch };
  });
});
const coinJar = createCoinJar($, (key, value) => {
  if (selected?.kind === 'coinJar') editLayout(() => { selectedBox()[key] = value; });
});
const giftAlerts = createFollowerAlerts({ request, gifts: true });
$('#gift-test').onclick = () => {
  const choice = $('#gift-sample').value;
  const repeatCount = choice === '12' ? 12 : 1;
  const name = { 1: 'Corazón', 12: 'Rosa', box: 'Caja de regalo', coins: 'Monedas', dance: 'Estrella' }[choice];
  const gift = normalizeGift({ user: { nickname: 'Nora' }, giftId: '1', repeatCount, repeatEnd: 1,
    gift: { type: repeatCount > 1 ? 1 : 0, name } }, 'preview');
  giftAlerts.sample(gift);
  void giftSound.play([], true);
  tts.thankGift(gift, true);
};
function openVoiceSettings(target) {
  $('#tts').open = true;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'center' });
}
$('#gift-voice').onclick = () => openVoiceSettings($('#tts-gift'));
$('#live-voice-settings').onclick = () => openVoiceSettings($('#tts summary'));
const alertAudio = { getAudio, layouts, library, monitor: () => soundboard.serialize().monitor, save: queueSave };
const wheelSound = createAlertSound(alertAudio, 'wheel');
const giftSound = createAlertSound(alertAudio, 'gift');
const followerSound = createAlertSound(alertAudio, 'follower');
$('#follower-test').addEventListener('click', () => void followerSound.play([], true));
function playAlertSound(kind, sound) {
  const formats = alertFormats(kind, layouts, sources, isPresent, included);
  if (formats.length) void sound.play(formats);
}
const streamTools = createStreamTools({ sound: wheelSound, fire: event => direction.fire(event), save: queueSave, recordEdit, configureChat: () => chatWidget.open() });
const tiktokChat = createTikTokChat({ token, receive: item => chatWidget.live(item, tiktokChat.direct ? 'directa' : 'TikFinity'),
  visitor: plaza.visit, visitorState: plaza.connection,
  gesture: plaza.gesture, bubble: plaza.bubble,
  report: data => liveGoals.report(data),
  askVoice: tts.askToEnable,
  coinJar,
  receiveGift(gift) {
    coinJar.receive(gift);
    giftAlerts.push(gift);
    tts.thankGift(gift);
    plaza.gift(gift);
  },
  stopVoice() { giftAlerts.reset(); giftSound.stop(); tts.disconnectChat(); }, preview: tts.previewComment });
const chatWidget = createChatWidget({ request, changed: queueSave, messagesChanged: tts.setMessages,
  skipTikTok: item => tiktokChat.activeDirect || (!tiktokChat.direct && tiktokChat.external && !item.follower),
  messageRejected: (item, reason) => songRequests.receive(item, reason),
  messageReceived(item) {
    if (!songRequests.receive(item)) tts.receive(item);
    streamTools.vote(item);
    liveGoals.receive(item);
  },
  joinReceived: item => tts.social(item),
  followerReceived: item => {
    if (!followerAlerts.push(item)) return false;
    tts.social(item);
    direction.fire('follower');
    liveGoals.receive(item);
    return true;
  },
  sessionChanged() { followerAlerts.reset(); followerSound.stop(); tts.stopAutomatic(); } });
let backgroundPlaying = false;
const backgroundMusic = createBackgroundMusic({ library, getAudio, save: queueSave,
  onPlayback(playing) {
    backgroundPlaying = playing;
    syncAvatarMusic();
  }
});
const multimedia = createMultimedia({
  currentScene, sources, layouts, liveSources, library, addMedia, save: queueSave, releaseSource, drawLayer, scenes, request,
  refresh() { renderSources(); queueSave(); },
  applyFrame(scene, source, drafts, dirty) {
    const apply = () => {
      for (const format of dirty) {
        const { x, y, w, h, fit, content, crop } = drafts[format];
        const box = source.boxes[format];
        Object.assign(box, { x, y, w, h, fit, crop: structuredClone(crop) });
        if (content) box.content = structuredClone(content);
        else delete box.content;
      }
    };
    if (scene === currentScene()) editLayout(apply);
    else apply();
    renderSources();
    queueSave();
  },
  async removeWidget(scene, source) {
    const refs = episodes.widgetReferences(source.id);
    if ([...layouts.values()].some(l => l.program?.layers.some(item => item.source.id === source.id))) {
      throw new Error('Este widget sigue en una salida retenida. Cambia esa salida antes de quitarlo.');
    }
    if (!await confirmAction('¿Eliminar «' + source.name + '» de «' + scene.name + '»? Se quitarán sus acciones en ' +
      refs.count + ' segmentos de la biblioteca. Los archivos se conservarán.')) return;
    if ([...layouts.values()].some(l=>l.program?.layers.some(item=>item.source.id===source.id))) return;
    refs.clear();
    if (scene === currentScene()) return removeSource(source);
    scene.layers = scene.layers.filter(layer => layer.id !== source.id);
    multimedia.remove(source);
    const live = liveSources.get(source.id);
    if (live) releaseSource(live);
    liveSources.delete(source.id);
    episodes.refreshWidgets();
    queueSave();
  },
  attachAudio(source, stream) {
    prepareAudio();
    if (stream) connectAudio(source, stream);
    else {
      source.audio = audio.createMediaElementSource(source.media);
      routeAudio(source);
    }
    void audio.resume();
  },
  add(scene, formats, presenter = false) {
    const layers = scene === currentScene() ? sources : scene.layers;
    const prefix = presenter ? 'Multimedia Presenter ' : 'Multimedia ';
    let number = 1;
    while (layers.some(s => s.name === prefix + number)) number++;
    const source = { id: crypto.randomUUID(), kind: 'multimedia', name: prefix + number, presenter,
      level: 100, audible: true, monitor: true, playlist: [], boxes: {} };
    for (const key of layouts.keys()) {
      const rect = key === 'horizontal' ? { x: 36, y: 18, w: 63, h: 64 } : { x: 3, y: 42, w: 94, h: 54 };
      source.boxes[key] = { ...rect, visible: true, included: formats ? formats.includes(key) : scene.outputs[key].enabled,
        fit: 'contain', crop: emptyCrop(), order: Math.max(-1, ...layers.map(l => l.boxes[key]?.order ?? -1)) + 1 };
    }
    if (scene === currentScene()) addSource(source, formats);
    else layers.push(source);
    episodes.refreshWidgets();
    queueSave();
    return source;
  }
});
const newsSubtitle = $('#news-subtitle');
newsSubtitle.addEventListener('input', queueSave);
const previewIntro = introPreview();
const introFor = (scene, episode) => introSettings(scene, episode, newsSubtitle.value);
$('#news-preview').onclick = () => previewIntro(newsSubtitle.value.trim());
const introForm=introEditor({library,addMedia,feedback});
const intros=createIntros({library,layouts,prepareAudio,context:()=>audio,volume:applyVolume,feedback,scene:currentScene});
$('#scene-preview').onclick = () => previewIntro(introFor({ subtitle: $('#scene-subtitle').value }).subtitle,introForm.read().seconds);
$('#intro-start').onclick=()=>{
  if (intros.running) intros.stopAll();
  else if (!switchingScene && currentScene()) intros.take(introFor(currentScene(),episodes.prepared()).subtitle);
};
const episodeLayers = scene => scene === currentScene() ? sources : scene.layers;
const widgetKinds = ['ticker','text','social','nowPlaying','songRequests','chat','spokenChat','followers','giftAlerts','neon','coinJar','goals','poll','wheel'];
for (const kind of widgetKinds) {
  const label = document.querySelector('[data-add="'+kind+'"]').textContent;
  $('#ep-widget-kind').add(new Option(label, kind));
}
$('#ep-widget-kind').add(new Option('Multimedia Presenter','presenter'));
function editExtras(scene,item) {
  const panel = $('#ep-overlays'), music = $('#ep-music');
  panel.replaceChildren();
  $('#ep-widget-add').disabled = !scene;
  music.replaceChildren(new Option('Mantener música',''),new Option('Pausar música','pause'),
    ...[...library.values()].filter(a => a.type.startsWith('audio/')).map(a => new Option(a.name,a.id)));
  music.value = item.music ?? '';
  function editMusicTrim() {
    music.parentElement.querySelector('.audio-trim')?.remove();
    const file = library.get(item.music)?.file;
    if (file) music.after(trimButton(file, item.musicTrim, value => { item.musicTrim = value; queueSave(); }));
  }
  editMusicTrim();
  music.onchange = () => { item.music = music.value; delete item.musicTrim; editMusicTrim(); queueSave(); };
  $('#ep-upload').onclick = () => $('#ep-audio').click();
  $('#ep-audio').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file?.type.startsWith('audio/')) return;
    try {
      const asset = await addMedia(file);
      library.set(asset.id,asset);
      item.music = asset.id;
      delete item.musicTrim;
      episodes.refreshWidgets();
      queueSave();
    } catch { notifyUser('No se pudo guardar la pista.'); }
  };
  if (!scene) return;
  const layers = episodeLayers(scene);
  $('#ep-widget-add').onclick = () => {
    const menu = $('#ep-widget-kind'), kind = menu.value;
    if (kind === 'presenter') return multimedia.addPresenter(scene,item);
    const source = { id:crypto.randomUUID(), kind, name:menu.selectedOptions[0].text, text:'' };
    const formats = [...layouts.keys()].filter(k => scene.outputs[k].enabled);
    setupSource(source,formats);
    for (const [format,box] of Object.entries(source.boxes)) {
      box.order = Math.max(-1,...layers.map(layer => layer.boxes[format].order))+1;
      box.visible = false;
    }
    layers.push(source);
    (item.overlays ??= {})[source.id] = { mode:'show', text:'' };
    if (scene === currentScene()) { liveSources.set(source.id,source); renderSources(); }
    else episodes.refreshWidgets();
    queueSave();
    panel.lastElementChild.open = true;
  };
  for (const source of layers.filter(s => widgetKinds.includes(s.kind))) {
    const details = document.createElement('details');
    const heading = document.createElement('summary');
    const cue = item.overlays?.[source.id] ?? {};
    const update = () => {
      heading.textContent = source.name + ' · ' + ({show:'Mostrar',hide:'Ocultar'}[cue.mode] ?? 'Mantener');
    };
    update();
    details.append(heading);
    const field = (title,key,input,value) => {
      const label = document.createElement('label');
      label.append(title,input);
      input.value = cue[key] ?? value;
      input.oninput = () => {
        if (input.type === 'number' && input.value === '') delete cue[key];
        else cue[key] = input.type === 'number' ? Math.max(key==='w'||key==='h'?1:0,Math.min(100,input.valueAsNumber || 0)) : input.value;
        if (key !== 'mode' && !cue.mode) cue.mode = mode.value = 'show';
        if (cue.mode) (item.overlays ??= {})[source.id] = cue;
        else if (item.overlays) delete item.overlays[source.id];
        update(); queueSave();
      };
      details.append(label);
    };
    const mode = document.createElement('select');
    mode.append(new Option('Mantener',''),new Option('Mostrar','show'),new Option('Ocultar','hide'));
    field('Al dar paso','mode',mode,'');
    if (['text','ticker','social'].includes(source.kind)) {
      const text = document.createElement('textarea');
      text.maxLength = 2000;
      field(source.kind==='ticker' ? 'Mensajes · uno por línea' : 'Texto','text',text,source.text ?? '');
    }
    if (source.kind === 'ticker') for (const [key,name] of [['direction','Dirección'],['speed','Velocidad'],['theme','Estilo']]) {
      const menu = $('#ticker-'+key).cloneNode(true);
      menu.removeAttribute('id');
      const prop = 'ticker'+key[0].toUpperCase()+key.slice(1);
      field(name,prop,menu,source.boxes.horizontal[prop] ?? menu.options[key==='speed'?1:0].value);
    }
    const group = document.createElement('div');
    group.className = 'actions';
    for (const [key,title] of [['x','X %'],['y','Y %'],['w','Ancho %'],['h','Alto %']]) {
      const input = document.createElement('input');
      input.type='number'; input.min='0'; input.max='100'; input.style.width='70px';
      field(title,key,input,'');
      input.placeholder='Escena';
      group.append(input.parentElement);
    }
    details.append(group);
    const remove=document.createElement('button');
    remove.className='delete-small';
    remove.textContent='Quitar acción del segmento';
    remove.onclick=async()=>{
      if (!item.overlays?.[source.id] || !await confirmAction('¿Quitar la acción de «'+source.name+'» de este segmento?')) return;
      delete item.overlays[source.id];
      episodes.refreshWidgets();queueSave();
    };
    details.append(remove);
    panel.append(details);
  }
}
const programContent = createProgramContent({media:multimedia,layouts,currentScene,volume:applyVolume,drawLayer,clock:()=>streamTools.clock,musicChanged:syncAvatarMusic});
const editor = createEpisodeEditor({media:multimedia,library,addMedia,request,drawLayer,liveSources,
  layers:episodeLayers,currentScene,save:queueSave,previewIntro});
const episodes = createEpisodes({ scenes, currentScene, switchScene, request, widgets: [multimedia], save: queueSave, editor, programContent,
  layers:episodeLayers, editExtras,
  introFor, previewIntro, rehearse: (entry, canvas) => direction.rehearseEntry(entry, canvas),
  locked: () => switchingScene || outputsStarting(),
  onTake(item, episode, starting) {
    intros.take(item.news ? item.caption?.trim() || introFor(currentScene(), episode).subtitle : null);
    for (const source of sources) {
      const cue = item.overlays?.[source.id];
      if (!cue) continue;
      if (cue.text != null) {
        clearTimeout(publishTimers.get(source.id));
        publishTimers.delete(source.id);
        tickerDrafts.get(currentScene())?.delete(source.id);
        source.text = cue.text;
      }
      for (const box of Object.values(source.boxes)) {
        box.visible = cue.mode === 'show';
        for (const key of ['x','y','w','h','tickerSpeed','tickerTheme','tickerDirection']) {
          if (cue[key] != null) box[key] = key === 'tickerSpeed' ? Number(cue[key]) : cue[key];
        }
      }
    }
    if (starting) ticker.reset(currentScene());
    if (starting || item.overlays) renderSources();
    if (item.music) backgroundMusic.take(item.music, item.musicTrim);
    if (item.voice) {
      $('#voice-effect').value = item.voice;
      $('#voice-effect').dispatchEvent(new Event('change'));
    }
    avatarControls.take(item.character, currentScene(), () => currentScene(), feedback);
  }
});
function sharedScreens() {
  return [...liveSources.values()].filter(s => s.kind === 'screen' && s.stream);
}
function updateCaptureButton() {
  const button = $('#release-captures');
  const count = multimedia.captureCount + sharedScreens().length + Number(Boolean(desktop.stream));
  button.hidden = !count;
  button.textContent = 'Liberar capturas (' + count + ')';
  button.disabled = switchingScene || [...layouts.values()].some(l => anyCapture(l) || verticalWindowOpen(l));
}
function releaseCaptures() {
  stopDesktop();
  multimedia.releaseCaptures();
  for (const source of sharedScreens()) releaseSource(source);
}
$('#release-captures').onclick = () => {
  updateCaptureButton();
  if ($('#release-captures').disabled) return;
  releaseCaptures();
  renderSources();
  episodes.refreshWidgets();
  feedback('Capturas detenidas. Puedes reconectar cada ventana desde Guion o Fuentes.');
};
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
for (const button of [$('#tts-kick'),$('#tools-kick')]) button.onclick=()=>{
  $('#kick-monitor').open=true;
  $('[data-jump="preview-controls"]').click();
  $('#kick-monitor summary').focus();
};
$('#tts-tiktok').addEventListener('click', () => {
  $('#live-monitor').open = true;
  $('[data-jump="preview-controls"]').click();
  $('#live-monitor summary').focus();
});
$('#follower-configure').addEventListener('click', () => chatWidget.open());

// Metadata is ephemeral. Only the position and visibility of the widget are saved.
const songAuto = $('#song-auto');
const songLines = $('#song-lines'), songCaption = $('#song-caption'), placement = $('#request-placement');
songLines.onchange = songCaption.oninput = placement.onchange = queueSave;
function musicPanel(id) {
  $('#song-requests').open = true;
  for (const button of document.querySelectorAll('.music-switch button')) {
    const target = button.getAttribute('aria-controls');
    button.setAttribute('aria-pressed', String(id === target));
    document.getElementById(target).hidden = id !== target;
  }
}
for (const button of document.querySelectorAll('.music-switch button'))
  button.onclick = () => musicPanel(button.getAttribute('aria-controls'));
const songLayout = $('#song-layout'), songContent = $('#song-content');
const separateButton = $('#request-separate');
function refreshMusicControls() {
  const separate = songLayout.value === 'separate';
  separateButton.hidden = !separate;
  for (const option of songContent.options)
    option.disabled = separate && ['both','approved'].includes(option.value);
  if (separate && songContent.selectedOptions[0]?.disabled) songContent.value = 'youtube';
  $('#song-fields').hidden = songContent.value === 'none';
  $('#song-lines-label').textContent = songContent.value === 'both' ? 'Peticiones extra' : 'Canciones debajo';
  $('#song-layout-help').textContent = separate
    ? 'La lista se coloca por separado. Puedes mantener la próxima pista debajo de Ahora suena.'
    : songContent.value === 'both'
      ? '«Sigue» muestra la próxima pista real. Debajo verás los pedidos aprobados sin repetirla.'
      : songContent.value === 'youtube' ? 'Incluye las recomendaciones que ya estén en la cola del reproductor.'
      : songContent.value === 'approved' ? 'Cada petición se retira cuando empieza a sonar.'
      : 'La cola queda oculta en pantalla. Puedes seguir aprobando peticiones.';
}
songLayout.onchange = () => {
  if (songLayout.value === 'combined' && songContent.value === 'youtube') songContent.value = 'both';
  refreshMusicControls();
  songContent.dispatchEvent(new Event('change'));
};
songContent.addEventListener('change',refreshMusicControls);
const songRequests = createSongRequests($('#song-requests'), queueSave, async control => {
  const link = songLink;
  if (!link?.connected || !link.id) {
    $('#song-requests').open = true;
    return {error:'offline'};
  }
  const result = await request('tab-focus','POST',{action:'music-request',id:link.id,control});
  return songLink === link ? result : {error:'stale'};
});
const requestWidgetButton = $('#request-widget');
const requestWidgets = (kind = 'nowPlaying') => sources.filter(source => source.kind === kind);
const requestWidgetFormats = () => [...layouts.keys()].filter(isPresent);
const coveredByRequests = (format, widgets) => widgets.some(source => included(source, format));
requestWidgetButton.onclick = () => addMusicWidget('nowPlaying','Ahora suena');
separateButton.onclick = () => addMusicWidget('songRequests','Peticiones musicales');
function addMusicWidget(kind,name) {
  const widgets = requestWidgets(kind);
  const missing = requestWidgetFormats().filter(format => !coveredByRequests(format, widgets));
  if (!missing.length) return;
  const existing = widgets[0];
  if (!existing) return addSource({ kind, name }, missing);
  editLayout(() => {
    for (const format of missing) {
      const box = existing.boxes[format];
      box.order = (ordered(format).at(-1)?.boxes[format].order ?? -1) + 1;
      box.included = box.visible = true;
    }
  });
  renderSources();
};
const songMeter = $('#song-meter');
const updateSongBars = createSongBars();
let songBars = [16, 34, 24, 42, 18];
let song;
let lastSongUpdate = 0;
let songLink;
const songCode = $('#song-code');
const songHelp = $('#song-help');
const sendSong = (action, id) => request('tab-focus', 'POST', { action, id, music: true });
const songButtons = readerButtons('song',sendSong);
const songStorage = 'masterrec.music.link';
const songVolume = $('#song-volume'), songMute = $('#song-mute'), songLevel = $('#song-level');
const pauseButton = $('#song-pause'), skipButton = $('#song-skip'), transportStatus = $('#song-transport-status');
let songPlayer, adjustingVolume = false, pendingTransport;
function transportNote(message = '') {
  transportStatus.hidden = !message;
  transportStatus.textContent = message;
}
function syncTransport() {
  const pending = pendingTransport;
  const changed = pending && songPlayer?.track && pending.track !== songPlayer.track;
  const toggled = pending && pending.action !== 'skip' && songPlayer?.paused === (pending.action === 'pause');
  if (pending && (pending.link !== songLink || changed || toggled)) {
    clearTimeout(pending.timer);
    pendingTransport = undefined;
    transportNote();
  }
  pauseButton.textContent = songPlayer?.paused ? 'Reanudar' : 'Pausar';
  pauseButton.disabled = !!pendingTransport || !songPlayer?.track;
  skipButton.disabled = !!pendingTransport || !songPlayer?.canSkip;
  if (!pendingTransport && songPlayer && !songPlayer.track)
    transportNote('Sin pista disponible. Para controlar la reproducción usa la extensión 1.8.7 o posterior.');
}
async function transport(action) {
  if (pendingTransport || !songPlayer?.track || !songLink?.id) return;
  const pending = pendingTransport = {action,track:songPlayer.track,link:songLink};
  function failed() {
    if (pendingTransport !== pending) return;
    pendingTransport = undefined;
    clearTimeout(pending.timer);
    syncTransport();
    transportNote('No se confirmó el cambio. Comprueba el reproductor de YouTube Music.');
  }
  pending.timer = setTimeout(failed,6500);
  transportNote('Esperando a YouTube Music…');
  syncTransport();
  const ok = await controlSong({transport:action,track:pending.track});
  if (!ok) failed();
}
pauseButton.onclick = () => void transport(songPlayer?.paused ? 'resume' : 'pause');
skipButton.onclick = () => void transport('skip');
function syncSongPlayer(player) {
  if (player?.id !== songPlayer?.id) adjustingVolume = false;
  if (player?.track !== songPlayer?.track && !pendingTransport) transportNote();
  songPlayer = player;
  syncTransport();
  songVolume.disabled = songMute.disabled = !player;
  songMute.textContent = player?.muted ? 'Activar sonido' : 'Silenciar';
  if (!adjustingVolume) {
    songVolume.value = player?.volume ?? 0;
    songLevel.value = player ? player.volume + '%' : '—';
  }
}
async function controlSong(change) {
  const link = songLink, player = songPlayer;
  if (!link?.id || !player) return;
  const result = await request('tab-focus','POST',{
    action:'music-control', id:link.id, control:{id:player.id, ...change}
  }).catch(()=>null);
  if (!result?.ok && link === songLink && player === songPlayer) syncSongPlayer();
  return result?.ok;
}
songVolume.oninput = () => {
  adjustingVolume = true;
  songLevel.value = songVolume.value + '%';
};
songVolume.onchange = () => {
  if (adjustingVolume) void controlSong({volume:songVolume.valueAsNumber});
  adjustingVolume = false;
};
songVolume.onpointercancel = () => {
  adjustingVolume = false;
  syncSongPlayer(songPlayer);
};
songMute.onclick = () => void controlSong({muted:!songPlayer?.muted});
function savedSongBinding() {
  try { return JSON.parse(localStorage.getItem(songStorage)); } catch { return; }
}
function unlinkSong(forget = false) {
  if (forget) {
    try { localStorage.removeItem(songStorage); } catch { /* Storage disabled. */ }
  }
  const previous = songLink;
  songLink = undefined;
  syncSongPlayer();
  transportNote();
  songButtons(null);
  if (previous?.id) void sendSong('release', previous.id).catch(() => {});
  songCode.value = '';
  songCode.hidden = true;
  songHelp.textContent = '';
  $('#song-pair').textContent = 'Copiar código de Ahora suena';
}
window.addEventListener('pagehide', () => unlinkSong());
$('#song-pair').onclick = async () => {
  unlinkSong(true);
  const link = songLink = {};
  showSong('', '', 'Preparando enlace…');
  try {
    const { id, code } = await sendSong('pair');
    if (!id || !code) throw new Error();
    if (songLink !== link) return void sendSong('release', id).catch(() => {});
    link.id = id;
    link.expires = performance.now() + 90000;
    songCode.value = 'MR-MUSIC-' + location.port + '-' + code;
    songCode.hidden = false;
    songCode.select();
    showSong('', '', 'Esperando a YouTube Music…');
    const copied = await navigator.clipboard?.writeText(songCode.value).then(() => true, () => false);
    if (songLink === link && !link.connected) {
      songHelp.textContent = (copied ? 'Código copiado. ' : 'Copia el código. ') +
        'Pégalo en la extensión de la pestaña de YouTube Music antes de 90 s y pulsa Vincular esta pestaña.';
    }
  } catch {
    if (songLink !== link) return;
    unlinkSong();
    showSong('', '', 'No se pudo crear el código. Inténtalo de nuevo.');
  }
};
async function pollSong(link) {
  if (link.pending) return;
  if (!link.id && link.binding) {
    link.pending = true;
    const restored = await request('tab-focus','POST',{action:'restore',music:true,binding:link.binding}).catch(()=>null);
    link.pending = false;
    if (songLink !== link) {
      if (restored?.id) void sendSong('release',restored.id).catch(()=>{});
      return;
    }
    if (!restored) return;
    if (!restored.id) {
      unlinkSong(true);
      showSong('', '', 'Vínculo no válido. Copia otro código.');
      return;
    }
    link.id = restored.id;
  }
  if (!link.id) return;
  link.pending = true;
  const result = await sendSong('song', link.id).catch(() => null);
  link.pending = false;
  if (songLink !== link) return;
  if (result?.binding && !link.binding) {
    link.binding = result.binding;
    songCode.hidden = true;
    songCode.value = '';
    try { localStorage.setItem(songStorage, JSON.stringify(link.binding)); } catch { link.temporary = true; }
  }
  songButtons(link,!!result?.waiting);
  syncSongPlayer(result?.ok ? result.player : undefined);
  if (link.binding && result && !result.ready) {
    if (!result.waiting) link.id = undefined;
    link.connected = false;
    songHelp.textContent = 'Desmarca la lectura para olvidar el vínculo.';
    showSong('', '', 'Vínculo guardado · abre YouTube Music en el navegador vinculado.');
    return;
  }
  if (result?.ready && result.ok) {
    link.connected = true;
    link.retrySince = null;
    link.lastResponse = performance.now();
    link.expires = link.lastResponse + 60000;
    songCode.hidden = true;
    songCode.value = '';
    songHelp.textContent = link.binding && !link.temporary
      ? 'Pestaña vinculada · vínculo guardado. Desmarca la lectura para olvidarlo.'
      : 'Pestaña vinculada solo esta sesión. Desmarca la lectura para desconectarla.';
    $('#song-pair').textContent = 'Vincular otra pestaña';
    showSong(result.song?.title, result.song?.artist, result.player?.paused ? 'Conectada · Reproducción en pausa' : 'Conectada · Reproducción en pausa o sin canción.', result.song?.upcoming);
  } else if (link.binding && (!link.connected || performance.now() >= link.expires)) {
    link.connected = false;
    link.retrySince ??= performance.now();
    if (performance.now() - link.retrySince >= 40000) {
      link.id = undefined;
      link.retrySince = null;
    }
    showSong('', '', 'Esperando respuesta de la pestaña…');
    songHelp.textContent = 'Reconectando con YouTube Music…';
  } else if (performance.now() >= link.expires) {
    unlinkSong();
    songHelp.textContent = link.connected ? 'Se perdió el enlace. Vuelve a vincular la pestaña.' : 'Código vencido. Copia uno nuevo.';
    showSong('', '', songHelp.textContent);
  } else if (link.connected) {
    songHelp.textContent = 'Reconectando con YouTube Music… Conserva la pestaña abierta.';
    if (performance.now() - link.lastResponse >= 6000) showSong('', '', 'Esperando respuesta de la pestaña…');
  }
  // The server paces the linked reader independently of window timers.
  if (result?.ready && songLink === link) void pollSong(link);
}
function syncAvatarMusic() {
  const episodeMusic=programContent.active().some(layer=>layer.kind==='music' && !layer.hidden && layer.level>0 && layer.media && !layer.media.paused);
  avatarControls.setMusic(backgroundPlaying || episodeMusic || (songAuto.checked && !!song));
}
function showSong(title, artist, empty = 'Sin canción', upcoming) {
  const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  song = clean(title) ? { title: clean(title), artist: clean(artist) } : null;
  const info = song ? [song.title, song.artist].filter(Boolean).join(' · ') : empty;
  if ($('#song-info').textContent !== info) $('#song-info').textContent = info;
  songRequests.setUpcoming(song ? upcoming : null);
  if (song && songAuto.checked) song.fan = songRequests.playback(song);
  syncAvatarMusic();
}
function requestSong() {
  if (!songAuto.checked) return;
  if (songLink) return void pollSong(songLink);
  if (performance.now() - lastSongUpdate > 5500) showSong('', '', 'Sin conexión en este perfil. Vincula la pestaña con el código de Ahora suena.');
  document.dispatchEvent(new Event('masterrec-song-request'));
}
const initialSongBinding = savedSongBinding();
songAuto.checked = !!initialSongBinding;
if (initialSongBinding) {
  $('#song-link').hidden = false;
  $('#song-form').hidden = true;
  songLink = {binding:initialSongBinding};
  songHelp.textContent = 'Recuperando vínculo de YouTube Music…';
  requestSong();
}
window.addEventListener('storage',event=>{
  if ((event.key === songStorage || event.key === null) && songLink?.binding &&
      savedSongBinding()?.id !== songLink.binding.id) {
    unlinkSong();
    songAuto.checked = false;
    $('#song-link').hidden = true;
    $('#song-form').hidden = false;
    showSong('', '', 'Vínculo cambiado en otra ventana.');
  }
});
songAuto.onchange = () => {
  unlinkSong(true);
  $('#song-link').hidden = !songAuto.checked;
  $('#song-form').hidden = songAuto.checked;
  lastSongUpdate = performance.now();
  showSong('', '', songAuto.checked ? 'Buscando YouTube Music…' : 'Sin canción');
  requestSong();
};
document.addEventListener('masterrec-song-result', event => {
  if (!songAuto.checked || songLink || typeof event.detail !== 'string' || event.detail.length > 8192) return;
  let data;
  try { data = JSON.parse(event.detail); } catch { return; }
  lastSongUpdate = performance.now();
  showSong(data?.title, data?.artist, 'No hay reproducción activa en YouTube Music.', data?.upcoming);
});
setInterval(requestSong, 2000);
$('#song-form').onsubmit = event => {
  event.preventDefault();
  if (!songAuto.checked) showSong($('#song-title').value, $('#song-artist').value);
};
$('#song-clear').onclick = () => {
  songAuto.checked = false;
  songAuto.onchange();
  $('#song-form').reset();
};

const drawNowPlaying = createSongCard(fitText);

function isCanvasWidget(kind) {
  return widgetKinds.includes(kind) || isStreamTool(kind);
}

function paintOverlay(layout) {
  const box = selected?.boxes[layout.format];
  const overlay = layout.overlay;
  overlay.hidden = !isPresent(layout.format) || !box?.visible || box.included === false || !isVisual(selected) || $('#edit-format').value !== layout.format;
  if (overlay.hidden) return;
  const trimming = !isCanvasWidget(selected.kind) && (cropMode || altHeld || layout.trimming);
  const rect = sourcePlacement(box, layout.canvas, selected.media)?.visible ?? box;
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
    node instanceof Element && node.matches('.screen, .sources, .media-panel, #live-rail, dialog, #undo-layout, #redo-layout, .vertical-window')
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

let pointerLayout, pointerSpot;
function pointFrom(layout) {
  pointerSpot = null;
  pointerLayout = layout;
  for (const item of layouts.values()) {
    item.screen.toggleAttribute('data-pointing', item === layout);
    item.element.querySelector('.pointer-tool').setAttribute('aria-pressed', item === layout);
  }
}
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && pointerLayout) pointFrom(null);
});
window.addEventListener('blur', () => { pointerSpot = null; });

function editingView(layout) {
  const { canvas, screen, frame, overlay } = layout;
  layout.element.querySelector('.pointer-tool').onclick = () => pointFrom(pointerLayout === layout ? null : layout);
  screen.addEventListener('pointerleave', () => { if (pointerLayout === layout) pointerSpot = null; });
  screen.addEventListener('pointermove', event => {
    if (pointerLayout !== layout) return;
    pointerSpot = null;
    const bounds = canvas.getBoundingClientRect();
    const x = 100 * (event.clientX - bounds.left) / bounds.width;
    const y = 100 * (event.clientY - bounds.top) / bounds.height;
    if (x < 0 || x > 100 || y < 0 || y > 100) return;
    const layers = layout.program?.layers ?? ordered(layout.format);
    for (let i = layers.length - 1; i >= 0; i--) {
      const source = layers[i].source ?? layers[i];
      const box = layers[i].box ?? source.boxes[layout.format];
      if (!box.visible || !['multimedia','screen','video','image'].includes(source.kind)) continue;
      const placement = sourcePlacement(box, canvas, source.media);
      if (!placement) continue;
      const { raw, visible:v } = placement;
      if (x < v.x || x > v.x + v.w || y < v.y || y > v.y + v.h) continue;
      pointerSpot = { media: source.media, x: (x - raw.x) / raw.w, y: (y - raw.y) / raw.h };
      break;
    }
  });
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
    if (pointerLayout === layout) { event.preventDefault(); return; }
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
    if (layout.alertHandle.contains(event.target) && layout.alertRect && !layout.program) {
      const alert = streamTools.beginAlertDrag(layout.format, layout.alertRect, Number(event.target.dataset.resize));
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
    const hit = item => {
      const box = item.boxes[layout.format];
      if (!box.visible || !isVisual(item)) return false;
      const rect = sourcePlacement(box, canvas, item.media)?.visible ?? box;
      return x >= rect.x && y >= rect.y && x <= rect.x + rect.w && y <= rect.y + rect.h;
    };
    // Respect the visible selection for dragging, without changing the paint order.
    const layers = ordered(layout.format);
    const top = layers.findLast(hit);
    const keep = !overlay.hidden && layers.includes(selected) && hit(selected);
    const source = handle || keep ? selected : top;
    if (!source) { clearSelection(); return; }
    selected = source;
    $('#edit-format').value = layout.format;
    const box = source.boxes[layout.format];
    const original = structuredClone(box);
    drag = { box, original, x, y, handle, bounds, before: layoutState(), scene: currentScene(),
      clickTarget: !handle && keep && top !== selected ? top : null,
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
    const { bounds, placement, x, y, handle } = drag;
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
    const rect = dragPicture(drag, dx, dy, event.shiftKey);
    if (rect) {
      const snap = drag.snap;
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
  screen.addEventListener('pointerup', () => {
    if (drag?.clickTarget && !drag.kind && drag.scene === currentScene()) {
      selected = drag.clickTarget;
      cropMode = false;
      renderSources();
    }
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
  layout.clipStart = element.querySelector('.clip-start');
  layout.clipStop = element.querySelector('.clip-stop');
  layout.clipStatus = element.querySelector('.clip-status');
  layout.clipStart.setAttribute('aria-label', 'REC · Grabar clip ' + format);
  layout.clipStop.setAttribute('aria-label', 'Detener clip ' + format);
  layout.clipStart.addEventListener('click', event => {
    if (directClick(event) && canStartClip(layout)) void startClip(layout);
  });
  layout.clipStop.addEventListener('click', event => {
    if (directClick(event)) void endOutput(layout, 'clipSession', 'clip');
  });
  layout.cameraButton = element.querySelector('.virtual-camera');
  if (format === 'vertical') {
    element.querySelector('.camera-controls').hidden = false;
    layout.cameraButton.addEventListener('click', () => toggleCamera(layout));
    layout.windowButton = element.querySelector('.vertical-window');
    layout.windowButton.addEventListener('click', () => openVerticalWindow(layout));
    layout.cleanButton = element.querySelector('.clean-window');
    layout.cleanButton.onclick = () => openVerticalWindow(layout, true);
    layout.gpuButton = element.querySelector('.gpu-window');
    layout.gpuButton.onclick = event => event.shiftKey ? openGpuWindow(layout) : openVerticalWindow(layout,true,true);
    layout.closeButton = element.querySelector('.close-window');
    layout.closeButton.onclick = () => layout.projector?.close();
    const check = element.querySelector('.camera-check');
    const result = element.querySelector('.camera-diagnostic');
    check.onclick = async () => {
      check.disabled = true;
      result.hidden = false;
      result.textContent = 'Buscando OBS Virtual Camera en Windows…';
      try {
        const { detected } = await request('camera-check');
        result.textContent = detected === null ? 'No se pudo consultar DirectShow. Puedes usar Ventana vertical.' :
          detected ? 'Windows detecta OBS Virtual Camera. Actívala aquí y añádela como cámara en LIVE Studio. Si no figura allí, captura Ventana vertical. Esta prueba no confirma la recepción en TikTok.' :
          'OBS Virtual Camera no aparece en DirectShow. Revisa la instalación de la cámara de OBS. Puedes usar Ventana vertical.';
      } catch { result.textContent = 'No se pudo completar la comprobación. Puedes usar Ventana vertical.'; }
      finally { check.disabled = false; }
    };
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
    if ((layout.program || layout.projector?.native) && verticalWindowOpen(layout)) return;
    const shortSide = Number(layout.quality.value);
    const longSide = shortSide === 720 ? 1280 : 1920;
    const width = format === 'horizontal' ? longSide : shortSide;
    const height = format === 'horizontal' ? shortSide : longSide;
    if (layout.resolution?.width === width) return;
    layout.resolution = { width, height };
    if (layout.projector?.ready) scheduleStandby(layout);
    sizePreview(layout, false);
    layout.projector?.report();
    layout.pasteboardPosition = null;
  };
  layout.quality.addEventListener('change', () => {
    currentScene().outputs[format].quality = layout.quality.value;
    layout.resize();
    syncDualStandby();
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
  new IntersectionObserver(([entry])=>{ layout.previewOffscreen=!entry.isIntersecting; },
    {rootMargin:'100px'}).observe(frame);
  layout.stop = element.querySelector('.stop');
  layout.stop.addEventListener('click', event => {
    if (allowOutputClick(event, [layout])) stopOutput(layout, false, 'preview');
  });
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
    audio = new AudioContext({ sampleRate:48000 });
    mix = audio.createGain();
    layouts.forEach(layout => {
      layout.audioOutput = audio.createGain();
      layout.recordBus = audio.createMediaStreamDestination();
      mix.connect(layout.audioOutput);
    });
    mixReady = voice.prepare(audio).then(available => {
      for (const { audioOutput, recordBus } of layouts.values()) {
        let limiter;
        const fallback = () => {
          if (limiter) {
            limiter.disconnect();
            try { audioOutput.disconnect(limiter); } catch { /* Connection failed during setup. */ }
          }
          const compressor = audio.createDynamicsCompressor();
          compressor.threshold.value = -4;
          compressor.knee.value = 0;
          compressor.ratio.value = 20;
          compressor.attack.value = .001;
          compressor.release.value = .15;
          audioOutput.connect(compressor).connect(recordBus);
          feedback('Protección de mezcla en modo de compatibilidad.', true);
        };
        if (!available) { fallback(); continue; }
        try {
          limiter = new AudioWorkletNode(audio, 'masterrec-mix', {
            channelCount:2, channelCountMode:'explicit', outputChannelCount:[2]
          });
          limiter.onprocessorerror = fallback;
          audioOutput.connect(limiter).connect(recordBus);
        } catch { fallback(); }
      }
      return available;
    });
    for (const layout of layouts.values()) trackPeak(layout.audioOutput, 'Mezcla ' + layout.format);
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
  source.stopPeak = trackPeak(source.meter, source.name, source);
  if (source.master) voice.attach(source);
  else source.audio.connect(source.meter);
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

function setupSource(source, formats) {
  source.id ??= crypto.randomUUID();
  source.level ??= 100;
  source.audible ??= source.kind === 'device' || source.kind === 'audioinput' || source.kind === 'audio';
  source.boxes ??= Object.fromEntries([...layouts.keys()].map(key => {
    const box = source.kind === 'chat' ? (key === 'horizontal' ? { x: 66, y: 46, w: 31, h: 49 } : { x: 8, y: 60, w: 84, h: 32 }) :
      source.kind === 'spokenChat' ? (key === 'horizontal' ? { x: 4, y: 72, w: 36, h: 25 } : { x: 6, y: 77, w: 80, h: 17 }) :
      source.kind === 'neon' ? (key === 'horizontal' ? { x: 32, y: 4, w: 36, h: 19.2 } : { x: 10, y: 6, w: 80, h: 13.5 }) :
      source.kind === 'coinJar' ? (key === 'horizontal' ? { x: 79, y: 6, w: 18, h: 41 } : { x: 55, y: 7, w: 40, h: 29 }) :
      source.kind === 'giftAlerts' ? (key === 'horizontal' ? { x: 4, y: 24, w: 36, h: 15 } : { x: 7, y: 24, w: 86, h: 14 }) :
      source.kind === 'followers' ? (key === 'horizontal' ? { x: 4, y: 8, w: 36, h: 15 } : { x: 7, y: 9, w: 86, h: 14 }) :
      isStreamTool(source.kind) ? (key === 'horizontal' ? { x: 53, y: 12, w: 42, h: 70 } : { x: 7, y: 16, w: 86, h: 55 }) :
      source.kind === 'nowPlaying' ? (key === 'horizontal' ? { x: 4, y: 78, w: 32, h: 13 } : { x: 6, y: 68, w: 78, h: 10 }) :
      source.kind === 'goals' ? (key === 'horizontal' ? { x: 4, y: 22, w: 26, h: 29 } : { x: 6, y: 18, w: 65, h: 23 }) :
      source.kind === 'songRequests' ? (key === 'horizontal' ? { x: 4, y: 29, w: 31, h: 46 } : { x: 6, y: 33, w: 76, h: 33 }) :
      source.kind === 'ticker' ? { x: 0, y: key === 'horizontal' ? 90 : 80, w: 100, h: key === 'horizontal' ? 8 : 4 } :
      source.kind === 'social' ? (key === 'horizontal' ? { x: 4, y: 6, w: 20, h: 15 } : { x: 6, y: 9, w: 40, h: 9.5 }) :
      source.kind === 'text' ? { x: 7, y: 79, w: 86, h: 14 } :
      !ordered(key).some(isVisual) ? { x: 0, y: 0, w: 100, h: 100 } : { x: 59, y: 58, w: 36, h: 36 };
    return [key, { ...box, visible: true, fit: 'contain', crop: emptyCrop(), order: (ordered(key).at(-1)?.boxes[key].order ?? -1) + 1 }];
  }));
  for (const format of layouts.keys()) source.boxes[format].included = formats.includes(format);
}
function addSource(source, formats = [...layouts.keys()].filter(isPresent)) {
  setupSource(source,formats);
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
  if (source.master) voice.detach();
  avatarControls.detach(source);
  if (source.stream) source.stream.getTracks().forEach(track => track.stop());
  if (source.media instanceof HTMLMediaElement) source.media.pause();
  source.audio?.disconnect();
  source.headphones?.disconnect();
  source.stopPeak?.();
  source.meter?.disconnect();
  source.routes?.forEach(gain => gain.disconnect());
  if (source.url) URL.revokeObjectURL(source.url);
  source.peer?.close();
  for (const key of ['stream', 'media', 'audio', 'audioDevice', 'headphones', 'meter', 'stopPeak', 'routes', 'url', 'meterElement', 'peer']) delete source[key];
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
    for (const track of stream.getTracks()) {
      if (source.kind === 'device' && track.kind === 'audio') {
        watchCardAudio(source, stream, track);
        continue;
      }
      track.addEventListener('ended', () => {
        if (source.stream !== stream) return;
        releaseSource(source);
        restartMessages.delete(source);
        renderSources();
        feedback(`Se desconectó ${source.name}. Puedes volver a conectarla desde Fuentes.`);
      }, { once: true });
    }
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    if (source.stream === stream) releaseSource(source);
    throw error;
  }
}

async function capture(kind, previous, formats) {
  void ensureAudio();
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: displayVideo(), audio: { restrictOwnAudio: true },
    selfBrowserSurface: 'exclude', systemAudio: 'exclude', windowAudio: 'window', surfaceSwitching: 'exclude'
  });
  const source = previous || { kind, name: captureNames[kind], level: 100, audible: false };
  for (const track of stream.getVideoTracks()) track.contentHint = 'motion';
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
    ...[...library.values()].filter(asset => !['wheel','gift'].includes(asset.usage)).map(asset => new Option(asset.name, asset.id)));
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

const sourceSearch = $('#source-search');
const searchable = text => text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
sourceSearch.oninput = () => {
  let count = 0;
  const query = searchable(sourceSearch.value.trim());
  for (const button of document.querySelectorAll('#source-dialog [data-add]')) {
    button.hidden = !searchable(button.textContent+' '+button.dataset.add).includes(query);
    if (!button.hidden) count++;
  }
  for (const menu of [$('#media-library'),$('#source-library')]) {
    for (const option of menu.options) {
      option.hidden = !!option.value && !searchable(option.text).includes(query);
      if (option.value && !option.hidden) count++;
    }
    if (menu.selectedOptions[0]?.hidden) menu.selectedIndex = 0;
  }
  $('#source-empty').hidden = !!count;
};
$('#open-sources').addEventListener('click', () => {
  sourceSearch.value = '';
  showLibrary();
  sourceSearch.oninput();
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
    if (kind === 'multimedia') return multimedia.add(currentScene(), formats);
    if (kind === 'text') return addSource({ kind, name: 'Texto', text: 'Título en pantalla' }, formats);
    if (kind === 'social') {
      addSource({ kind, name: 'Redes sociales', text: '' }, formats);
      $('#social-user').focus();
      return;
    }
    if (kind === 'ticker') return addSource({ kind, name: 'Cinta de noticias', text: '' }, formats);
    if (kind === 'goals') {
      addSource({ kind, name:'Metas LIVE' }, formats);
      $('[data-jump="preview-controls"]').click();
      liveGoals.open();
      return;
    }
    if (kind === 'nowPlaying' || kind === 'songRequests') {
      const requests = kind === 'songRequests';
      const panel = $('#song-requests');
      musicPanel(requests ? 'music-orders' : 'now-playing');
      if (requests) {
        $('#music-create').open = true;
        songLayout.value = 'separate';
        refreshMusicControls();
      }
      addSource({ kind, name: requests ? 'Peticiones musicales' : 'Ahora suena' }, formats);
      panel.open = true;
      panel.scrollIntoView({ block: 'center' });
      if (requests) $('#request-title').focus();
      return;
    }
    if (kind === 'followers') return addSource({ kind, name: 'Alertas de seguidores' }, formats);
    if (kind === 'neon') return addSource({ kind, name: 'Neon Sign' }, formats);
    if (kind === 'coinJar') return addSource({ kind, name: 'Coin Jar' }, formats);
    if (kind === 'giftAlerts') return addSource({ kind, name: 'Alertas de regalos' }, formats);
    if (kind === 'spokenChat') return addSource({ kind, name: 'Últimos mensajes leídos' }, formats);
    if (isStreamTool(kind)) {
      addSource({ kind, name: streamToolLabel(kind) }, formats);
      if (kind === 'wheel') direction.show('wheel');
      else streamTools.open();
      return;
    }
    if (kind === 'chat') {
      addSource({ kind, name: 'Chat combinado' }, formats);
      if (!chatWidget.serialize() && !liveConnected() && !kickConnected() && !tiktokChat.external) chatWidget.open();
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
      trimMedia(media, source.trim, source.loop ?? true);
      media.playsInline = true;
      source.audio = audio.createMediaElementSource(media);
      routeAudio(source);
      if (source.kind === 'video') await media.play().catch(error => {
        if (error.name !== 'NotAllowedError') throw error;
      });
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

$('#media').accept += ',' + videoExtensions;
$('#media').addEventListener('change', async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  const formats = addFormats();
  try {
    const scene = currentScene();
    const progress = message => { $('#media-progress').textContent = message; };
    progress('Abriendo archivo…');
    const asset = await addMedia(await prepareImport(file, request, progress));
    library.set(asset.id, asset);
    if (scene !== currentScene() || !$('#source-dialog').open) {
      feedback('Archivo guardado en la biblioteca. Añádelo a la escena cuando quieras.');
      return;
    }
    await addFromLibrary(asset, formats);
  } catch (error) {
    $('#source-dialog').close();
    feedback(`No se pudo abrir el archivo: ${error.message}`, true);
  } finally { $('#media-progress').textContent = ''; }
});

$('#reuse-media').addEventListener('click', () => void addFromLibrary(library.get($('#media-library').value), addFormats())
  .catch(error => feedback(error.message, true)));

$('#reuse-source').addEventListener('click', async () => {
  const saved = reusableSources().get($('#source-library').value);
  if (!saved) return;
  const formats = addFormats();
  const source = saved.kind === 'multimedia' ? {} : liveSources.get(saved.id) ?? {};
  Object.assign(source, structuredClone(saved));
  if (source.kind === 'multimedia') source.id = crypto.randomUUID();
  for (const format of layouts.keys()) source.boxes[format].order = (ordered(format).at(-1)?.boxes[format].order ?? -1) + 1;
  try {
    if (source.asset && !source.media) await mediaElement(source);
    else if (source.kind === 'audio' && source.media) trimMedia(source.media, source.trim, Boolean(source.loop));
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

const repairingAudio = new WeakSet();
function cardAudio(source) {
  const saved = source.devices?.audioinput;
  return source.kind === 'device' && source.stream?.getVideoTracks()[0]?.readyState === 'live' &&
    saved?.id && saved.id !== 'none' ? saved : null;
}

function watchCardAudio(source, stream, track) {
  track.addEventListener('ended', () => {
    if (source.stream !== stream || !stream.getAudioTracks().includes(track)) return;
    stream.removeTrack(track);
    void repairCardAudio(source);
  }, { once: true });
}

function recoverMissingAudio(source) {
  if (cardAudio(source) && !source.stream.getAudioTracks().length) void repairCardAudio(source);
}

navigator.mediaDevices?.addEventListener('devicechange', () => {
  for (const source of sources) recoverMissingAudio(source);
});

// Reopen only the configured audio endpoint. Never stop video, change the mix,
// or substitute the default microphone when a USB interface is absent.
async function repairCardAudio(source, manual = false) {
  const saved = cardAudio(source);
  const stream = source.stream;
  if (!saved || repairingAudio.has(stream) || restarting.has(source)) return;
  const current = () => source.stream === stream && cardAudio(source)?.id === saved.id &&
    liveSources.get(source.id) === source && !restarting.has(source);
  repairingAudio.add(stream);
  let fresh;
  try {
    if (manual) await ensureAudio();
    else if (saved.id === 'default' ||
      (await navigator.permissions.query({ name: 'microphone' }).catch(() => null))?.state !== 'granted') {
      throw Error('Comprueba la entrada y el permiso de audio.');
    }
    for (const delay of manual ? [0] : [400, 1200, 3000]) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      if (!current()) return;
      const id = resolveInput(saved, 'audioinput', await bounded(navigator.mediaDevices.enumerateDevices(), 4000));
      if (!current()) return;
      if (!id) continue;
      try {
        fresh = await bounded(navigator.mediaDevices.getUserMedia({ audio: audioConstraints(id), video: false }), 6000, stopTracks);
      } catch (error) {
        if (manual || error.name === 'NotAllowedError') throw error;
        continue;
      }
      if (!current()) return;
      const track = fresh.getAudioTracks()[0];
      if (!track || track.readyState !== 'live') throw Error('No se recibió audio.');
      prepareAudio();
      if (source.meter) {
        const node = audio.createMediaStreamSource(fresh);
        node.connect(source.meter);
        source.audio.disconnect();
        source.audio = node;
        source.audioDevice = track.getSettings().deviceId || id;
      } else connectAudio(source, fresh);
      for (const old of stream.getAudioTracks()) {
        stream.removeTrack(old);
        old.stop();
      }
      stream.addTrack(track);
      fresh = null;
      watchCardAudio(source, stream, track);
      lastInputs.set(source, { ...lastInputs.get(source), audioinput: { id: source.audioDevice, label: track.label } });
      void audio.resume().catch(() => {});
      const status = sharedMicrophone(source) ? 'La entrada coincide con el micrófono principal. Revisa Configurar dispositivo.' :
        !listening(source, source) ? '«Yo» está en Mudo.' : '«Yo» al ' + (source.monitorLevel ?? source.level) + '%.';
      restartStatus(source, 'Entrada de audio reconectada. ' + status);
      return;
    }
    throw Error('Entrada de audio no disponible.');
  } catch (error) {
    if (current()) restartStatus(source, error.message + ' Usa Recuperar audio o Configurar dispositivo.', true);
  } finally {
    if (fresh) stopTracks(fresh);
    repairingAudio.delete(stream);
    if (current() && sources.includes(source)) renderSources();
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
  if (cardAudio(source)) {
    const repair = document.createElement('button');
    repair.type = 'button';
    repair.className = 'repair-audio';
    repair.textContent = repairingAudio.has(source.stream) ? 'Recuperando audio…' : 'Recuperar audio';
    repair.disabled = repairingAudio.has(source.stream);
    repair.title = 'Reconectar solo el sonido de la capturadora sin cortar la imagen';
    repair.onclick = () => {
      repair.disabled = true;
      repair.textContent = 'Recuperando audio…';
      void repairCardAudio(source, true);
    };
    control.append(repair);
  }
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
    const ready = voice.prepare(audio);
    stream = await navigator.mediaDevices.getUserMedia({ audio:voice.constraints() });
    await ready;
    const input = { stream, name: 'Micrófono', level: 100, audible: true, master: true };
    connectAudio(input, stream);
    microphone = input;
    setMic(true);
    renderMixer();
    stream.getAudioTracks()[0].addEventListener('ended', () => {
      if (microphone !== input) return;
      releaseSource(input);
      if (microphone === input) microphone = null;
      setMic(Boolean(microphone));
      voice.ended();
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
  if (source.kind === 'multimedia') multimedia.remove(source);
  if (![...scenes.values()].some(scene => scene.id !== sceneId && scene.layers.some(layer => layer.id === source.id)) &&
    ![...layouts.values()].some(layout => layout.program?.layers.some(layer => layer.source === source))) {
    releaseSource(source);
    liveSources.delete(source.id);
  }
  if (selected === source) selected = sources.at(-1);
  renderSources();
  queueSave();
}

const separateMonitor = source => ['device', 'audioinput'].includes(source.kind);
const monitorEnabled = (kind, preference) => preference ?? ['device', 'audioinput', 'audio', 'video'].includes(kind);
const listening = (source, input) => monitorEnabled(source.kind, input.monitor) &&
  (input.audible || (separateMonitor(source) && input.monitorLevel != null));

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
  const inputs = [microphone, desktop, ...liveSources.values(), ...programContent.inputs()].filter(source => source?.meter);
  const routes = new Map();
  const monitor = new Map();
  const choose = (map, source, level, route) => {
    const key = source.audioDevice || source;
    if (level > (map.get(key)?.level ?? 0)) map.set(key, { level, route });
  };
  for (const [format, layout] of layouts) {
    const track = new Map();
    for (const source of inputs) {
      const input = source.definition ? (programContent.forLayout(layout).includes(source) && !source.hidden &&
        (isPresent(format)||layout.program) && included(source,format) && source.boxes[format].visible ? source : null) :
        source.master || source === desktop ? source : layout.program ? layout.program.layers.find(item => item.source === source) :
        isPresent(format) && sources.includes(source) && included(source, format) ? source : null;
      if (!input) continue;
      // A louder scene copy of the primary mic would bypass the effects and mute.
      if (sharedMicrophone(source)) continue;
      if (source.master && intros.muted(layout)) continue;
      if (source.kind === 'multimedia' && !(input.box ?? source.boxes[format]).visible) continue;
      const level = input.level / 100;
      const factor = source.master || source.kind === 'audioinput' || source === desktop ? 1 : direction.gain(layout);
      if (input.audible) choose(track, source, level * factor, source.routes.get(format));
      if (listening(source, input)) choose(monitor, source, (input.monitorLevel ?? input.level) / 100, source.headphones);
    }
    for (const { level, route } of track.values()) routes.set(route, level);
  }
  for (const { level, route } of monitor.values()) routes.set(route, level);
  for (const source of inputs) {
    for (const gain of [...source.routes.values(), source.headphones]) gain.gain.value = routes.get(gain) ?? 0;
  }
}

function inputControls(source, change, controls, quick) {
  const group = document.createElement('div');
  group.className = 'mix-pair';
  if (quick) {
    const title = document.createElement('strong');
    title.textContent = source.name;
    group.append(title);
  }
  for (const local of [false, true]) {
    const line = document.createElement('div');
    line.className = 'mix-line';
    const label = document.createElement('span');
    label.textContent = local ? 'Yo' : 'Público';
    const slider = document.createElement('input');
    slider.type = 'range';
    const value = document.createElement('output');
    const toggle = document.createElement('button');
    toggle.type = 'button';
    slider.setAttribute('aria-label', quick ? label.textContent + ' · ' + source.name :
      (local ? 'Monitor de ' : 'Volumen de ') + source.name);
    toggle.setAttribute('aria-label', quick ? 'Alternar ' + label.textContent + ' · ' + source.name :
      (local ? 'Escuchar ' + source.name + ' en el computador' : 'Enviar ' + source.name + ' al público'));
    const active = () => local ? listening(source, source) : source.audible;
    slider.oninput = () => change(local ? 'monitorLevel' : 'level', Number(slider.value));
    toggle.onclick = () => change(local ? 'monitor' : 'audible', !active());
    controls.push(() => {
      slider.value = local ? source.monitorLevel ?? source.level : source.level;
      value.value = slider.value + '%';
      toggle.setAttribute('aria-pressed', String(active()));
      toggle.textContent = active() ? 'Activo' : 'Mudo';
      toggle.title = active() ? 'Silenciar' : 'Activar';
    });
    line.append(label, slider, value, toggle);
    group.append(audioWave(() => source.meter, () => active() ? Number(slider.value) / 100 : 0), line);
  }
  if (source.kind==='device') {
    const hint=document.createElement('small');
    const send=document.createElement('button');
    send.type='button';
    send.className='card-public';
    send.textContent='Conectar sonido al público';
    send.onclick=()=>{
      if (!source.level) change('level',Math.min(100,source.monitorLevel || 70));
      change('audible',true);
    };
    controls.push(()=>{
      const muted=!source.audible || !source.level;
      const local=listening(source,source) && (source.monitorLevel ?? source.level)>0;
      hint.textContent=local ? 'Solo tú escuchas esta entrada. El público no recibe su sonido.' :
        'El sonido de esta entrada está silenciado para el público.';
      hint.hidden=send.hidden=!muted;
    });
    group.append(hint,send);
  }
  return group;
}

function updateDesktop() {
  const connected = Boolean(desktop.stream);
  songMeter.options[1].text = connected ? 'Escritorio' : 'Escritorio (sin captura)';
  $('#desktop-connect').textContent = connected ? 'Desconectar' : 'Conectar audio';
  $('#desktop-send').disabled = !connected;
  $('#desktop-send').textContent = desktop.audible ? 'Activo' : 'Mudo';
  $('#desktop-send').setAttribute('aria-pressed', String(desktop.audible));
  $('#desktop-level').value = desktop.level;
  $('#desktop-percent').value = desktop.level + '%';
  updateCaptureButton();
}

function stopDesktop() {
  if (!desktop.stream) return;
  desktop.audible = false;
  releaseSource(desktop);
  updateDesktop();
  $('#desktop-status').textContent = 'Audio del escritorio desconectado.';
}

$('#desktop-level').closest('.mix-line').before(audioWave(() => desktop.meter, () => desktop.audible ? desktop.level / 100 : 0));
$('#desktop-connect').onclick = async event => {
  if (desktop.stream) return stopDesktop();
  const button = event.currentTarget;
  button.disabled = true;
  let stream;
  try {
    const ready = ensureAudio();
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: true, audio: { restrictOwnAudio: true, suppressLocalAudioPlayback: false },
      systemAudio: 'include', windowAudio: 'window', selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude'
    });
    const tab = stream.getVideoTracks()[0]?.getSettings().displaySurface === 'browser';
    for (const track of stream.getVideoTracks()) track.stop();
    const [track] = stream.getAudioTracks();
    if (!track) throw new Error('Sin audio. Vuelve a conectar y marca Compartir audio.');
    await ready;
    if (track.readyState !== 'live') throw new Error('La captura ya terminó.');
    desktop.stream = new MediaStream([track]);
    desktop.audible = false;
    connectAudio(desktop, desktop.stream);
    track.addEventListener('ended', () => {
      if (desktop.stream?.getAudioTracks()[0] === track) stopDesktop();
    }, { once: true });
    $('#desktop-status').textContent = tab ? 'Pestaña conectada. Pulsa Mudo para enviar su sonido.' :
      'El sistema puede incluir tu escucha privada y notificaciones. Para aislar la PS5, comparte solo una pestaña.';
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    stopDesktop();
    $('#desktop-status').textContent = error.name === 'NotAllowedError' ? 'No se compartió audio.' : error.message;
  } finally {
    button.disabled = false;
    updateDesktop();
  }
};
$('#desktop-send').onclick = () => {
  if (!desktop.stream) return;
  desktop.audible = !desktop.audible;
  applyVolume();
  updateDesktop();
};
$('#desktop-level').oninput = event => {
  desktop.level = Number(event.target.value);
  applyVolume();
  updateDesktop();
  queueSave();
};

function renderMixer() {
  applyVolume();
  const quick = $('#quick-inputs');
  quick.replaceChildren();
  const inputs = [microphone, ...sources].filter(source => source?.meter);
  const selectedMeter = songMeter.value;
  songMeter.replaceChildren(songMeter.options[0], songMeter.options[1],
    ...sources.filter(source => source.meter).map(source => new Option(source.name, source.id)));
  songMeter.value = selectedMeter;
  if (songMeter.selectedIndex < 0) songMeter.selectedIndex = 0;
  $('#mixer').replaceChildren(...inputs.map(source => {
    const row = document.createElement('div');
    row.className = 'mixer-row';
    const name = document.createElement('span');
    name.textContent = source.name;
    if (sharedMicrophone(source)) {
      source.meterElement = undefined;
      name.textContent += microphone ? ' · Usa el micrófono principal' : ' · Micrófono principal apagado';
      row.append(name);
      return row;
    }
    if (separateMonitor(source)) {
      const meter = document.createElement('meter');
      meter.setAttribute('aria-label', 'Nivel de ' + source.name);
      source.meterElement = meter;
      const controls = [];
      const sync = () => controls.forEach(update => update());
      const change = (key, value) => {
        if (!source.audible && source.monitorLevel == null) source.monitor = false;
        source.monitorLevel ??= source.level;
        source[key] = value;
        applyVolume();
        sync();
        queueSave();
      };
      row.append(name, meter, inputControls(source, change, controls, false));
      quick.append(inputControls(source, change, controls, true));
      sync();
      return row;
    }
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
    const wave = audioWave(() => source.meter, () => source.audible ? source.level / 100 : 0);
    row.append(name, meter, wave, volume, mute, speaker);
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
        source.loop = !source.loop;
        trimMedia(source.media, source.trim, source.loop);
        loop.setAttribute('aria-pressed', source.loop);
        queueSave();
      });
      const mediaControls = document.createElement('div');
      mediaControls.className = 'actions';
      mediaControls.append(play, loop);
      if (source.kind === 'audio') {
        mediaControls.append(trimButton(library.get(source.asset)?.file, source.trim, value => {
          source.trim = value;
          trimMedia(source.media, value, Boolean(source.loop));
          queueSave();
        }));
        source.media.onpause = () => { play.textContent = 'Reproducir'; };
        source.media.onplay = () => { play.textContent = 'Pausar'; };
      }
      row.append(mediaControls);
    }
    return row;
  }));
  if (!inputs.length) $('#mixer').textContent = 'Añade una entrada o activa el micrófono.';
}

setInterval(updatePeaks, 100);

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
    renderSources();
  });
  refresh();
  return group;
}

// Display order runs from front to back. Include the gaps between rows as drop targets.
const sourcePanel = $('#sources');
function clearSourceDrop() {
  const marked = sourcePanel.querySelector('[data-drop]');
  if (marked) delete marked.dataset.drop;
}
function sourceDropSlot(clientY) {
  const rows = [...sourcePanel.children];
  const index = rows.findIndex(row => {
    const bounds = row.getBoundingClientRect();
    return clientY < bounds.top + bounds.height / 2;
  });
  return index < 0 ? rows.length : index;
}
sourcePanel.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('application/x-masterrec-source')) return;
  event.preventDefault();
  const next = sourcePanel.children[sourceDropSlot(event.clientY)];
  clearSourceDrop();
  const target = next ?? sourcePanel.lastElementChild;
  if (target) target.dataset.drop = next ? 'before' : 'after';
});
sourcePanel.addEventListener('dragleave', event => {
  if (!sourcePanel.contains(event.relatedTarget)) clearSourceDrop();
});
sourcePanel.addEventListener('dragend', clearSourceDrop);
sourcePanel.addEventListener('drop', event => {
  if (!event.dataTransfer.types.includes('application/x-masterrec-source')) return;
  event.preventDefault();
  const slot = sourceDropSlot(event.clientY);
  clearSourceDrop();
  const format = $('#edit-format').value;
  const layers = ordered(format);
  const id = event.dataTransfer.getData('application/x-masterrec-source');
  const current = layers.findIndex(item => item.id === id);
  if (current < 0) return;
  const insertion = layers.length - slot;
  const index = insertion - Number(current < insertion);
  if (index !== current) reorder(layers[current], index, format);
});

function renderSources() {
  plazaEditor.refresh();
  multimedia.scenePanel();
  episodes.refreshWidgets();
  ticker.sync(currentScene(), sources, streamTools.clock);
  avatarControls.update(sources.some(source => source.kind === 'avatar'));
  direction.refresh();
  const format = $('#edit-format').value;
  const widgets = sources.filter(source => (isCanvasWidget(source.kind) || source.kind === 'multimedia') && [...layouts.keys()].some(format => isPresent(format) && included(source, format)));
  const requests = requestWidgets();
  const formats = requestWidgetFormats();
  const assigned = formats.filter(format => coveredByRequests(format, requests));
  requestWidgetButton.disabled = assigned.length === formats.length;
  const lists = requestWidgets('songRequests');
  separateButton.disabled = formats.every(key => coveredByRequests(key, lists));
  $('#request-widget-status').textContent = assigned.length ? 'En escena · ' + assigned.join(' y ') : '';
  $('#quick-poll').hidden = !widgets.some(source => source.kind === 'poll');
  $('#quick-widgets').replaceChildren(...widgets.map(source => {
    const row = document.createElement('div');
    row.className = 'live-buttons';
    const label = document.createElement('span');
    label.textContent = source.name;
    row.append(label, sourceVisibility(source));
    return row;
  }));
  sourcePanel.replaceChildren(...ordered(format).reverse().map(source => {
    const row = document.createElement('div');
    row.className = 'source-row';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'source';
    button.textContent = source.name;
    button.setAttribute('aria-pressed', source === selected);
    button.addEventListener('click', () => { selected = source; cropMode = false; renderSources(); });
    button.draggable = true;
    button.title = 'Arrastra para ordenar en ' + format;
    button.ondragstart = event => {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('application/x-masterrec-source', source.id);
    };
    row.append(button);
    if (isVisual(source)) row.append(sourceVisibility(source));
    const del=document.createElement('button');
    del.className='delete-small';
    del.type='button';
    del.textContent='×';
    del.title='Eliminar '+source.name;
    del.setAttribute('aria-label',del.title);
    del.onclick=()=>askRemoveSource(source);
    row.append(del);
    const videoTrack = source.kind === 'device' && source.stream?.getVideoTracks()[0];
    if (videoTrack || (captureNames[source.kind] && !source.stream) || (source.asset && !source.media)) {
      const note = document.createElement('span');
      note.className = 'source-note';
      if (videoTrack) {
        const { width, height, frameRate } = videoTrack.getSettings();
        note.textContent = width && height ? `Entrada ${width} × ${height}${frameRate ? ` · ${Math.round(frameRate)} fps negociados` : ''}` : 'Entrada de video conectada';
        if (!source.stream.getAudioTracks().length) note.textContent += ' · Sin audio';
      } else note.textContent = source.asset ? 'Archivo no disponible' : 'Pendiente de conexión';
      row.append(note);
    }
    if (source.devices && ['device', 'audioinput'].includes(source.kind)) row.append(restartControl(source));
    return row;
  }));
  if (!sources.length) sourcePanel.textContent = 'Añade una fuente para empezar.';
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
  multimedia.controls(selected);
  const box = selectedBox();
  const precise = value => Math.round(value * 10) / 10;
  for (const input of geometry) input.value = precise(box[input.dataset.geometry]);
  for (const input of cropInputs) input.value = precise(box.crop[input.dataset.crop]);
  $('#fit').value = box.fit;
  $('#source-name').value = selected.name;
  $('#layer-scope').value = [...layouts.keys()].every(format => included(selected, format)) ? 'both' :
    [...layouts.keys()].find(format => included(selected, format));
  $('#text-label').hidden = selected.kind !== 'text';
  $('#social-options').hidden = selected.kind !== 'social';
  if (selected.kind === 'social') {
    const draft = socialDrafts.get(currentScene())?.get(selected.id);
    $('#social-platform').value = draft?.platform ?? box.socialPlatform ?? 'kick';
    $('#social-user').value = draft?.user ?? selected.text ?? '';
    previewSocial();
  }
  $('#ticker-options').hidden = selected.kind !== 'ticker';
  if (selected.kind === 'ticker') {
    $('#ticker-text').value = tickerDrafts.get(currentScene())?.get(selected.id) ?? selected.text;
    $('#ticker-direction').value = box.tickerDirection ?? 'left';
    $('#ticker-speed').value = String(box.tickerSpeed ?? 3);
    $('#ticker-theme').value = box.tickerTheme ?? 'mint';
    $('#ticker-pause').textContent = box.tickerPaused ? 'Reanudar cinta' : 'Pausar cinta';
  }
  $('#chat-source-options').hidden = selected.kind !== 'chat';
  $('#chat-compact').checked = !!box.compactChat;
  $('#spoken-options').hidden = selected.kind !== 'spokenChat';
  $('#spoken-history').value = box.spokenHistory ?? 1;
  $('#follower-options').hidden = selected.kind !== 'followers';
  inspectNeon(selected.kind === 'neon' ? box.neon ?? neonDefaults : null);
  $('#jar-options').hidden = selected.kind !== 'coinJar';
  if (selected.kind === 'coinJar') coinJar.inspect(box);
  $('#dancer-options').hidden = !['followers', 'giftAlerts'].includes(selected.kind);
  $('#dancer-size').value = box.dancerSize ?? 96;
  $('#gift-options').hidden = selected.kind !== 'giftAlerts';
  $('#gift-initials').checked = !!box.giftInitials;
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
$('#dancer-size').onchange = event => {
  if (['followers', 'giftAlerts'].includes(selected?.kind))
    editLayout(() => { selectedBox().dancerSize = Number(event.target.value); });
};
$('#gift-initials').onchange = event => {
  if (selected?.kind === 'giftAlerts') editLayout(() => { selectedBox().giftInitials = event.target.checked; });
};
$('#spoken-history').onchange = event => {
  if (selected?.kind === 'spokenChat') editLayout(() => { selectedBox().spokenHistory = Number(event.target.value); });
};
$('#chat-compact').onchange = event => {
  if (selected?.kind === 'chat') editLayout(() => { selectedBox().compactChat = event.target.checked; });
};
const socialDrafts = new WeakMap();
function previewSocial() {
  const canvas = $('#social-preview');
  const ctx = canvas.getContext('2d');
  const text = handleText($('#social-user').value);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawHandle(ctx, $('#social-platform').value, text || '@tuusuario', 0, 0, canvas.width, canvas.height);
  $('#social-apply').disabled = !text || /\s|[@/:]/.test(text.slice(1));
}
$('#social-user').oninput = $('#social-platform').onchange = () => {
  if (selected?.kind !== 'social') return;
  const scene = currentScene();
  if (!socialDrafts.has(scene)) socialDrafts.set(scene, new Map());
  socialDrafts.get(scene).set(selected.id, { user: $('#social-user').value, platform: $('#social-platform').value });
  previewSocial();
};
$('#social-apply').onclick = () => {
  if (selected?.kind !== 'social') return;
  editLayout(() => {
    selected.text = handleText($('#social-user').value);
    for (const box of Object.values(selected.boxes)) box.socialPlatform = $('#social-platform').value;
  });
  socialDrafts.get(currentScene())?.delete(selected.id);
  renderLayer();
};

const tickerDrafts = new WeakMap();
const publishTimers = new Map();
$('#ticker-text').oninput = event => {
  const scene = currentScene();
  const id = selected.id;
  clearTimeout(publishTimers.get(id));
  publishTimers.set(id,setTimeout(() => {
    publishTimers.delete(id);
    const drafts = tickerDrafts.get(scene);
    if (!drafts?.has(id)) return;
    const layers = episodeLayers(scene);
    const source = layers.find(s => s.id === id);
    if (!source) return;
    const apply = () => { source.text = drafts.get(id).trim(); drafts.delete(id); };
    if (scene === currentScene()) editLayout(apply);
    else { apply(); queueSave(); }
    ticker.sync(scene,layers,streamTools.clock);
  },400));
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
async function askRemoveSource(source) {
  if (!source) return;
  const scene=currentScene();
  if (source.kind === 'multimedia') {
    try { await multimedia.removeWidget(scene, source); }
    catch (error) { feedback(error.message, true); }
  } else if (await confirmAction('¿Quitar «'+source.name+'» de la escena «'+scene.name+'»?') &&
    scene===currentScene() && sources.includes(source)) removeSource(source);
}
$('#remove').addEventListener('click', () => askRemoveSource(selected));
for (const [id, delta] of [['raise', 1], ['lower', -1]]) $(`#${id}`).addEventListener('click', () => {
  const format = $('#edit-format').value;
  reorder(selected, ordered(format).indexOf(selected) + delta, format);
});

function drawLayer(context, canvas, source, box, text, chat) {
  paintLayer(context,canvas,source,box,text,chat);
  if (source.kind === 'avatar' && source.media?.readyState >= 2 && chat?.format) {
    const key = chat.scene && plazaKey(chat.scene, source);
    if (!box.plazaWalk) plaza.draw(context, canvas, box, chat.format, key);
    else {
      const rect = plazaPicture(box, canvas, source.media);
      if (rect) plaza.draw(context, canvas, { ...rect, plazaWalk: box.plazaWalk }, chat.format, key);
    }
  }
  const caption=source.files?.[source.index]?.title ?? source.mediaTitle;
  if (!caption?.trim() || !source.media) return;
  const left=Math.max(0,box.x)*canvas.width/100, right=Math.min(100,box.x+box.w)*canvas.width/100;
  const bottom=Math.min(100,box.y+box.h)*canvas.height/100;
  const height=Math.min(canvas.height*.06,canvas.width*.072,box.h*canvas.height/300);
  if (right-left<24 || bottom<=0 || height<6) return;
  context.save();
  try {
    context.fillStyle='rgba(8,15,19,.85)';
    context.fillRect(left,bottom-height,right-left,height);
    context.fillStyle='#fff';
    context.textAlign='center';
    context.textBaseline='middle';
    context.font='600 '+height*.53+'px "Segoe UI",sans-serif';
    context.fillText(caption.trim(),(left+right)/2,bottom-height/2,right-left-16);
  } finally { context.restore(); }
}
function paintLayer(context, canvas, source, box, text, chat) {
  const x = box.x * canvas.width / 100;
  const y = box.y * canvas.height / 100;
  const w = box.w * canvas.width / 100;
  const h = box.h * canvas.height / 100;
  if (source.kind === 'social') {
    drawHandle(context, box.socialPlatform, text ?? source.text, x, y, w, h);
    return;
  }
  if (source.kind === 'goals') {
    liveGoals.draw(context, chat.scene?.id, x,y,w,h,streamTools.clock);
    return;
  }
  if (source.kind === 'songRequests') {
    if (!chat?.combinedPlayer) songRequests.draw(context, x, y, w, h, streamTools.clock);
    return;
  }
  if (source.kind === 'nowPlaying') {
    drawNowPlaying(context, x, y, w, h, song, songBars,
      song && songRequests.displayLines(song, Number(songLines.value), songCaption.value));
    return;
  }
  if (source.kind === 'chat') {
    chatWidget.draw(context, x, y, w, h, chat, box.compactChat);
    return;
  }
  if (source.kind === 'spokenChat') {
    spokenChat.draw(context, x, y, w, h, box.spokenHistory);
    return;
  }
  if (source.kind === 'neon') {
    drawNeon(context, box.neon ?? neonDefaults, x, y, w, h, streamTools.clock);
    return;
  }
  if (source.kind === 'coinJar') {
    coinJar.draw(context, box, x, y, w, h);
    return;
  }
  if (source.kind === 'followers' || source.kind === 'giftAlerts') {
    (source.kind === 'followers' ? followerAlerts : giftAlerts).draw(context, x, y, w, h, chat, box.giftInitials, box.dancerSize);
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
  if (source.previousMedia) {
    const t = Math.min(1, Math.max(0, (performance.now() - source.fadeStart) / 400));
    context.save();
    try {
      context.globalAlpha *= 1 - t;
      drawLayer(context, canvas, { media: source.previousMedia }, box, text, chat);
    } finally { context.restore(); }
    context.save();
    try {
      context.globalAlpha *= t;
      drawLayer(context, canvas, { media: source.media }, box, text, chat);
    } finally { context.restore(); }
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
  const spot = pointerSpot?.media === media ? pointerSpot : null;
  const image = source.kind==='device' ? devicesInProgram.get(media) : media;
  if (!spot && !decorated && dw>0 && dh>0) {
    // Crop a wide console feed in source pixels before scaling to portrait.
    // Preserve the canvas transform for animated layers and the editor pasteboard.
    const left=Math.max(dx,x), top=Math.max(dy,y);
    const width=Math.min(dx+dw,x+w)-left, height=Math.min(dy+dh,y+h)-top;
    if (width>0 && height>0) context.drawImage(image,
      sx+(left-dx)*sw/dw,sy+(top-dy)*sh/dh,width*sw/dw,height*sh/dh,left,top,width,height);
    return;
  }
  context.save();
  try {
    context.beginPath();
    context.rect(x, y, w, h);
    context.clip();
    if (decorated) {
      drawMediaEffects(context, image, [sx, sy, sw, sh], [dx, dy, dw, dh], {
        x: visible.x * canvas.width / 100, y: visible.y * canvas.height / 100,
        w: visible.w * canvas.width / 100, h: visible.h * canvas.height / 100
      }, effects, frameImage(effects.frameId));
    } else context.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
    if (spot) {
      const { raw } = placement;
      const px = raw.x + raw.w * spot.x, py = raw.y + raw.h * spot.y;
      if (px < visible.x || py < visible.y || px > visible.x + visible.w || py > visible.y + visible.h) return;
      context.translate(px * canvas.width / 100, py * canvas.height / 100);
      const radius = Math.min(canvas.width, canvas.height) * .016;
      context.beginPath();
      context.arc(0, 0, radius, 0, 2 * Math.PI);
      context.fillStyle = 'rgba(255,210,0,.30)';
      context.fill();
      context.lineWidth = radius * .32;
      context.strokeStyle = '#151515';
      context.stroke();
      context.lineWidth = radius * .17;
      context.strokeStyle = '#ffdb25';
      context.stroke();
      context.beginPath();
      context.arc(0, 0, radius * .22, 0, 2 * Math.PI);
      context.fillStyle = '#ffdb25';
      context.fill();
    }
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
  const chat = { format, scene: layout.program?.scene ?? currentScene(), preview: !anyCapture(layout) && !verticalWindowOpen(layout),
    twitchOnly: Boolean(layout.session?.twitchChat ?? layout.starting?.twitchChat) };
  // Check the actual layers of this output, including a held program, without changing saved boxes.
  chat.combinedPlayer = song && songLayout.value === 'combined' && layers.some(layer => {
    const source = layer.source ?? layer;
    return source.kind === 'nowPlaying' && (layer.box ?? source.boxes[format]).visible;
  });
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
  if (!programCanvas) {
    if (editing || layout.program) programContent.draw(context,format,programContent.forLayout(layout),chat);
    const title = layout.program ? layout.program.title : editing && episodes.title(chat.scene);
    if (title) drawSegmentTitle(context,title);
    layout.alertRect = (editing || layout.program) && streamTools.drawGoal(chat.scene, context, format);
  }
  if (!programCanvas && editing) intros.paint(context,intros.shared,streamTools.clock);
  if (overflow) drawPasteboard(layout, overflow, chat);
}

function renderScenes() {
  $('#scenes').replaceChildren(...[...scenes.values()].map(scene => new Option(scene.name, scene.id, false, scene.id === sceneId)));
}

async function switchScene(id, fromCue = false, entry, applyWidgets) {
  if (!scenes.has(id) || switchingScene || outputsStarting()) return;
  pointerSpot = null;
  const previous = currentScene();
  const scene = scenes.get(id);
  if (previous) {
    if (previous!==scene) intros.stopAll();
    if (!fromCue) direction.cancel(true);
    direction.prepare(scene, entry);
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
      if (source.kind === 'avatar') {
        for (const box of Object.values(source.boxes)) {
          const walk = normalizePlazaWalk(box.plazaWalk);
          if (walk) box.plazaWalk = walk;
          else delete box.plazaWalk;
        }
      }
      if (source.media instanceof HTMLMediaElement) trimMedia(source.media, source.trim, Boolean(source.loop));
      liveSources.set(source.id, source);
      return source;
    });
    sources.splice(0, sources.length, ...next);
    sceneId = id;
    if (!applyWidgets && previous && previous !== scene) programContent.clear();
    liveGoals.activate();
    streamTools.activate(scene);
    backgroundMusic.activate(scene);
    syncMusic();
    selected = sources.at(-1);
    cropMode = false;
    // Install predecoded media before yielding to file or hardware reconnection.
    applyWidgets?.();
    const missing = next.filter(source => source.asset && !source.media);
    const loaded = await Promise.allSettled(missing.map(mediaElement));
    if (loaded.some(result => result.status === 'rejected')) feedback('Uno o más archivos de esta escena no se pudieron cargar.', true);
    renderScenes();
    refreshSceneOutputs();
    renderSources();
    for (const source of next) {
      if (source.kind === 'avatar' && !source.stream) void attachAvatar(source);
      if (!['device', 'audioinput'].includes(source.kind)) continue;
      try {
        if (!source.stream) await restorePhysical(source);
        recoverMissingAudio(source);
      }
      catch (error) { feedback(`No se pudo reconectar ${source.name}: ${error.message}`, true); }
    }
    renderSources();
  } finally {
    direction.ready();
    switchingScene = false;
    multimedia.pauseInactive();
    episodes.refresh();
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
  programContent.sweep();
}

$('#scenes').addEventListener('change', event => void switchScene(event.target.value));
function protectedScene(scene) {
  for (const layout of layouts.values()) {
    if (layout.program?.scene===scene) return 'En una salida retenida';
    if (scene===currentScene() && hasProgramOutput(layout)) return 'Cambia de escena antes de eliminarla durante una salida';
  }
  if (scene===currentScene() && episodes.prepared()?.ready===false) return 'En uso por el presentador';
  return '';
}

function sceneUsage(scene) {
  const segments=episodes.serialize().reduce((sum,book)=>sum+book.steps.filter(step=>step.scene===scene.id).length,0);
  const cues=direction.serialize().cues.filter(cue=>cue.steps.some(step=>step.type==='scene' && step.value===scene.id)).length;
  return [segments && (segments===1?'1 segmento':segments+' segmentos'),cues && (cues===1?'1 secuencia':cues+' secuencias')].filter(Boolean).join(' · ');
}

setupSceneManager({scenes,trash:sceneTrash,current:currentScene,protectedReason:protectedScene,usage:sceneUsage,
  async apply(action,items) {
    const removing=action==='remove';
    const from=removing?scenes:sceneTrash;
    function validate() {
      if (switchingScene || outputsStarting() || episodes.busy() || [...layouts.keys()].some(format=>direction.active(format)))
        throw Error('Espera a que termine la transición o la secuencia y vuelve a intentarlo.');
      if (items.some(scene=>from.get(scene.id)!==scene) || (removing && (items.length>=scenes.size || items.some(protectedScene))))
        throw Error('Cambió el programa. Revisa la selección antes de continuar.');
    }
    validate();
    if (removing && items.includes(currentScene())) {
      const next=[...scenes.values()].find(scene=>!items.includes(scene));
      await switchScene(next.id,false,{kind:'cut'});
      validate();
      if (currentScene()!==next) throw Error('No se pudo activar la escena de reemplazo.');
    }
    for (const scene of items) {
      from.delete(scene.id);
      if (removing) sceneTrash.set(scene.id,scene);
      if (action==='restore') scenes.set(scene.id,scene);
    }
    if (removing) {
      const keep=new Set([...scenes.values()].flatMap(scene=>episodeLayers(scene).map(layer=>layer.id)));
      for (const layout of layouts.values()) for (const item of layout.program?.layers??[]) keep.add(item.source.id);
      for (const scene of items) for (const layer of scene.layers) {
        if (keep.has(layer.id)) continue;
        const live=liveSources.get(layer.id);
        if (layer.kind==='multimedia') multimedia.remove(layer);
        if (live) releaseSource(live);
        liveSources.delete(layer.id);
      }
    }
    renderScenes();
    episodes.refresh();
    direction.refresh();
    applyVolume();
    saveNow();
    feedback((removing?'En la papelera':action==='restore'?'Restauradas':'Eliminadas definitivamente')+' · '+items.length);
  }
});
for (const [button, operation, title] of [['#new-scene', 'new', 'Nueva escena'], ['#copy-scene', 'copy', 'Duplicar escena'],
  ['#rename-scene', 'rename', 'Configurar escena']]) $(button).addEventListener('click', () => {
  sceneOperation = operation;
  $('#scene-dialog-title').textContent = title;
  const name = scenes.get(sceneId).name;
  $('#scene-name').value = operation === 'new' ? '' : operation === 'copy' ? `${name} (copia)` : name;
  const outputs = operation === 'new' ? defaultOutputs() : currentScene().outputs;
  $('#scene-intro').checked = operation !== 'new' && !!currentScene().intro;
  introForm.load(operation==='new'?undefined:currentScene().introOptions);
  $('#scene-subtitle').value = operation === 'new' ? '' : currentScene().subtitle ?? '';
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
  const introOptions=introForm.read();
  if ($('#intro-timed').checked && !introOptions.seconds) {
    $('#scene-error').textContent='Indica al menos un segundo de cuenta atrás.';
    return;
  }
  $('#scene-dialog').close();
  const intro = $('#scene-intro').checked, subtitle = $('#scene-subtitle').value.trim();
  if (sceneOperation === 'rename') {
    direction.cancel(true);
    updatePrograms(previous, outputs);
    previous.name = name;
    Object.assign(previous, { intro, subtitle, introOptions });
    episodes.refresh();
    previous.outputs = outputs;
    renderScenes();
    refreshSceneOutputs();
    renderSources();
    queueSave();
    return;
  }
  const id = crypto.randomUUID();
  const copy = sceneOperation === 'copy';
  const layers = copy ? snapshot() : [];
  for (const layer of layers) if (layer.kind === 'multimedia') layer.id = crypto.randomUUID();
  scenes.set(id, { id, name, outputs, layers, intro, subtitle, introOptions,
    entry: copy ? structuredClone(previous.entry) : undefined,
    music: copy ? structuredClone(previous.music) : {}, streamTools: copy ? structuredClone(previous.streamTools) : {} });
  await switchScene(id);
});

// Keep a 30 fps clock while focus is on another window. Skip deadlines missed during a stall.
const isStreaming = layout => layout.session?.mode === 'stream' || layout.session?.mode === 'both';
const checks = diagnostics({devicesInProgram,request, layouts, isStreaming, chatWidget, tts, currentScene});
async function measurePreparation(canvas,prepare) {
  const start=performance.now();
  try { return await prepare(); }
  finally {
    projectorSample({event:'encoder_prepare',format:canvas.width>canvas.height?'horizontal':'vertical',
      gap:Math.round(performance.now()-start)});
  }
}
async function prepareSurface(width,height) {
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  canvas.getContext('2d',{alpha:false});
  const recorder=await measurePreparation(canvas,()=>prepareRecorder(canvas,captureBitrate(Math.min(width,height),true)));
  return recorder ? {canvas,recorder} : null;
}
const standby=clipStandby(prepareSurface);
const dualStandby=clipStandby(prepareSurface);
function syncDualStandby() {
  const h=layouts.get('horizontal'), v=layouts.get('vertical');
  if (!v?.projector?.ready || v.projector.native || !verticalWindowOpen(v) ||
      !h || h.mode.value!=='record' || v.mode.value!=='record' ||
      h.session || (v.session && v.session.mode!=='record' && !v.session.stopping) || clipRunning(h) || cameraRunning(v)) {
    dualStandby.clear();
    return;
  }
  // Keep a returned encoder across staggered stops. Never open a new one
  // while the vertical recording is still running.
  if (!h.starting && !v.starting && !v.session && !clipRunning(v))
    dualStandby.schedule(h.resolution.width,h.resolution.height);
}
function scheduleStandby(layout) {
  if (layout.format!=='vertical' || !layout.projector?.ready || !verticalWindowOpen(layout) ||
      layout.clipSession || layout.clipStarting || records(layout.session?.mode)) return;
  standby.schedule(layout.resolution.width,layout.resolution.height);
  syncDualStandby();
}
window.addEventListener('pagehide',standby.clear);
window.addEventListener('pagehide',dualStandby.clear);
let nextFrame = performance.now() + framePeriod;
let previewTick = 0;
let previewPaint = 0;
let reducePreviewUntil = 0;
let previewRequest;

function closeProjector(layout, projector) {
  if (layout.projector !== projector) return;
  layout.projector = null;
  standby.clear();
  dualStandby.clear();
  layout.element.querySelector('.window-size').textContent = '';
  if (!hasProgramOutput(layout)) { layout.program = null; programContent.sweep(); }
  layout.windowButton.setAttribute('aria-pressed', 'false');
  layout.windowButton.disabled = layout.gpuButton.disabled = layout.cleanButton.disabled = false;
  layout.closeButton.hidden = true;
  layout.resize();
  updateOutputButtons();
}

function openGpuWindow(layout) {
  if (verticalWindowOpen(layout)) return;
  const canvas = document.createElement('canvas');
  const {width,height} = layout.resolution;
  Object.assign(canvas,{width,height});
  const status = layout.element.querySelector('.window-size');
  const current = () => layout.projector===projector;
  const projector = layout.projector = {
    native:true, context:canvas.getContext('2d',{alpha:false}), trace:clipWatch(projectorSample,checks.clip),
    since:performance.now(), frames:0, paints:0, stalls:[],
    report() {
      status.textContent = (projector.ready ? `Captura MasterRec - TikTok GPU · Direct3D 11 · ${width} × ${height}` + (projector.measurable?' · Medición lista':'') :
        'Preparando TikTok GPU…') + (projector.rate ?? '');
      if (projector.slowSamples>=2) status.textContent+=' · Entrega irregular. Para PS5, prueba TikTok sin bordes.';
    },
    close() {
      if (!current()) return;
      projector.dispose?.();
      closeProjector(layout,projector);
    }
  };
  function fail(error) {
    if (!current()) return;
    projector.close();
    feedback(error.message+' Puedes usar TikTok sin bordes.',true);
  }
  layout.windowButton.disabled = layout.cleanButton.disabled = layout.gpuButton.disabled = true;
  layout.closeButton.hidden = false;
  projector.report();
  updateOutputButtons();
  void startGpuWindow({projector,request,current,fail,ready(){
    projector.ready=true;
    projector.report();
    scheduleStandby(layout);
  }}).catch(fail);
}

async function openVerticalWindow(layout, clean = false, direct = false) {
  if (verticalWindowOpen(layout)) {
    layout.projector.window?.focus();
    return;
  }
  const height = Math.floor(Math.min(layout.resolution.height / window.devicePixelRatio,
    screen.availHeight - 80, (screen.availWidth - 24) * 16 / 9) / 16) * 16;
  const width = height * 9 / 16;
  const popup = window.open('', 'MasterRecVerticalProgram', `popup,width=${width},height=${height}`);
  if (!popup) {
    projectorSample({event:'blocked'});
    feedback('Permite las ventanas emergentes de Broadcast para abrir la salida vertical.', true);
    return;
  }
  const doc = popup.document;
  const id = crypto.randomUUID().replaceAll('-', '');
  doc.title = clean ? 'MasterRec-Vertical-' + id : 'MasterRec · Ventana vertical';
  doc.documentElement.lang = 'es';
  doc.body.style.cssText = 'margin:0;background:#000;display:grid;place-items:center;min-height:100vh;overflow:hidden';
  const canvas = doc.createElement('canvas');
  canvas.style.cssText = 'display:block;width:min(100vw,56.25vh);height:min(100vh,177.7778vw)';
  canvas.setAttribute('aria-label', 'Salida vertical de MasterRec');
  doc.body.replaceChildren(canvas);
  const presenter = direct && canvas.getContext('bitmaprenderer',{alpha:false});
  if (direct && !presenter) {
    popup.close();
    return feedback('Presentación directa no disponible. Usa TikTok sin bordes.',true);
  }
  const source = direct ? document.createElement('canvas') : canvas;
  if (direct) Object.assign(canvas,{width:layout.resolution.width,height:layout.resolution.height});
  const status = layout.element.querySelector('.window-size');
  function report() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.round(rect.width * popup.devicePixelRatio);
    const h = Math.round(rect.height * popup.devicePixelRatio);
    status.textContent = `Lienzo ${layout.resolution.width} × ${layout.resolution.height} · Imagen visible ≈ ${w} × ${h}` +
      (projector.rate ?? '') +
      (doc.hidden ? ' · Ventana oculta' : '') +
      (clean ? !projector.ready ? ' · Preparando ventana sin bordes…' :
        w !== layout.resolution.width || h !== layout.resolution.height ? ' · Tamaño distinto al lienzo. Cierra y vuelve a abrir la ventana.' :
        direct ? ' · Captura MasterRec - TikTok GPU Directo. Doble clic para cambiar de lado.' :
        ' · Captura MasterRec - TikTok 9x16. Doble clic para cambiar de lado.' :
        w < layout.resolution.width ? ' · Amplía la ventana o haz doble clic para pantalla completa.' : '');
  }
  // Present the complete composition together, including the background and all overlays.
  const projector = { window: popup, context: source.getContext('2d', { alpha: false }), report,
    since: performance.now(), frames: 0, paints: 0, stalls: [] };
  if (direct) {
    // Transfer complete snapshots on the next refresh. The recording and
    // previews still need the original surface for the rest of drawFrame.
    let latest, pending=false;
    popup.addEventListener('pagehide',()=>latest?.close(),{once:true});
    projector.present=()=>{
      if (pending) return;
      pending=true;
      createImageBitmap(source).then(bitmap=>{
        if (layout.projector!==projector || popup.closed) return bitmap.close();
        latest?.close();
        latest=bitmap;
        if (projector.pending) return;
        projector.pending=true;
        popup.requestAnimationFrame(()=>{
          projector.pending=false;
          if (layout.projector!==projector || popup.closed) return latest?.close();
          if (canvas.width!==latest.width || canvas.height!==latest.height) {
            canvas.width=latest.width;
            canvas.height=latest.height;
          }
          presenter.transferFromImageBitmap(latest);
          latest=null;
          projector.paints++;
          checks.frame('Repintado estimado');
        });
      }).catch(()=>{
        if (layout.projector!==projector) return;
        popup.close();
        feedback('Falló la presentación directa. Usa TikTok sin bordes.',true);
      }).finally(()=>{ pending=false; });
    };
  }
  layout.projector = projector;
  projector.close = () => popup.close();
  layout.gpuButton.disabled = true;
  projector.trace=clipWatch(projectorSample,checks.clip);
  popup.addEventListener('resize', report);
  canvas.ondblclick = async () => {
    if (clean) {
      if (projector.ready) {
        projector.right = !projector.right;
        doc.title = (projector.right ? 'MasterRec-Right-' : 'MasterRec-Vertical-') + id;
      }
      return;
    }
    try {
      if (doc.fullscreenElement) await doc.exitFullscreen();
      else await doc.documentElement.requestFullscreen();
    } catch { feedback('No se pudo cambiar la pantalla completa de la ventana vertical.', true); }
  };
  report();
  layout.windowButton.setAttribute('aria-pressed', 'true');
  layout.cleanButton.disabled = true;
  layout.closeButton.hidden = false;
  updateOutputButtons();
  popup.addEventListener('pagehide', () => {
    closeProjector(layout,projector);
  }, { once: true });
  popup.focus();
  if (clean) {
    popup.addEventListener('keydown', event => { if (event.key === 'Escape') popup.close(); });
    // Edge initially reports the opener's outer dimensions while creating the HWND.
    for (let attempt = 0; attempt < 10; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      if (layout.projector !== projector || popup.closed) return;
      const border = popup.outerWidth - popup.innerWidth;
      if (border > 0 && border < 80 && popup.outerHeight - popup.innerHeight >= border) break;
    }
    if (layout.projector !== projector || popup.closed) return;
    // Chromium keeps its inner resize frame minus one physical pixel after removing the caption.
    const dx = popup.outerWidth - popup.innerWidth;
    const dy = popup.outerHeight - popup.innerHeight;
    const scale = popup.devicePixelRatio;
    request('vertical-window', 'POST', { id, direct, width: layout.resolution.width,
      border: Math.max(0, Math.round(dx * scale / 2) - 1), inset: Math.round((dy - dx) * scale) })
      .then(() => {
        if (layout.projector !== projector || popup.closed) return;
        projector.ready = true;
        scheduleStandby(layout);
        report();
      }).catch(error => {
        if (layout.projector !== projector || popup.closed) return;
        popup.close();
        feedback(error.message + ' Puedes usar Ventana vertical.', true);
      });
  }
}

function projectorSample(data) {
  void request('projector-sample','POST',data).catch(()=>{});
}
function paintVerticalWindow(layout, program) {
  const projector = layout.projector;
  if (!projector || projector.window?.closed) return;
  const { context } = projector;
  const { canvas } = context;
  if (canvas.width !== layout.resolution.width || canvas.height !== layout.resolution.height) {
    canvas.width = layout.resolution.width;
    canvas.height = layout.resolution.height;
  }
  if (program) context.drawImage(program, 0, 0, canvas.width, canvas.height);
  else draw(layout, context, false);
  projector.frames++;
  markFrame(projector);
  checks.frame('Composición',projector.lastFrame);
  projector.trace.frame(projector.lastFrame);
  if (projector.native) projector.encode();
  else if (projector.present) projector.present();
  else if (!projector.pending) {
    projector.pending = true;
    projector.window.requestAnimationFrame(() => {
      projector.pending = false;
      projector.paints++;
      checks.frame('Repintado estimado');
    });
  }
  const now = performance.now();
  if (now - projector.since >= 2000) {
    const fps = count => Math.round(count * 1000 / (now - projector.since));
    if (projector.native && projector.ready)
      projector.slowSamples = fps(projector.paints)<28 ? (projector.slowSamples??0)+1 : 0;
    const deviceRates=[];
    const inputs = displayRates(layout, projector,deviceRates);
    const inputGaps=devicesInProgram.takeGaps();
    checks.sample(projector,deviceRates,now);
    projector.logGap=Math.max(projector.logGap??0,projector.recentFrameGap??0);
    // Persist short dips immediately, including stalls masked by catch-up frames.
    if (inputGaps || now-(projector.loggedAt??-Infinity)>=10000 || projector.logGap>=67 ||
        fps(projector.frames)<29 || fps(projector.paints)<29 || deviceRates.some(rate=>rate<29) || projector.videoDrops>0) {
      projectorSample({native:!!projector.native,fps:projector.frames*1000/(now-projector.since),paints:projector.paints*1000/(now-projector.since),
        inputGaps,inputs:deviceRates,gap:projector.logGap,dropped:projector.videoDrops,pauses:projector.logPauses});
      projector.logGap=0;
      projector.logPauses=0;
      projector.videoDrops=0;
      projector.loggedAt=now;
    }
    projector.stalls = projector.stalls.filter(stall => now - stall.time < 60000);
    const peak = projector.stalls.reduce((max, stall) => Math.max(max, stall.gap), 0);
    projector.rate = ` · Composición ${fps(projector.frames)} fps · ${projector.native?'Entrega al reproductor':projector.present?'Imágenes presentadas':'Repintados estimados'} ${fps(projector.paints)} fps · Mayor intervalo ${projector.recentFrameGap ?? 0} ms` +
      (inputs.length ? ' · ' + inputs.join(' · ') : '') +
      ` · Pausas ≥ 67 ms en 60 s: ${projector.stalls.length}` + (peak ? ` (máx. ${peak} ms)` : '');
    projector.frames = projector.paints = projector.recentFrameGap = 0;
    projector.since = now;
    projector.report();
  }
}

// Only shrink the editor's copy. Program, projector and recording keep their native pixels.
function sizePreview(layout, reduced) {
  const { canvas, resolution, previewWidth } = layout;
  const step = layout.format === 'horizontal' ? 16 : 9;
  const width = reduced && previewWidth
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

function paintPreviews(stride, programActive) {
  previewRequest = undefined;
  previewPaint = (previewPaint + 1) % 6;
  const now = performance.now();
  for (const layout of layouts.values()) {
    const active = hasProgramOutput(layout);
    if (programActive && layout.previewOffscreen && !layout.editingDrag) continue;
    if (programActive && verticalWindowOpen(layouts.get('vertical')) && !layout.editingDrag &&
        nextFrame-performance.now()<(active?5:10)) continue;
    if (!isPresent(layout.format) && !active) continue;
    if (programActive && !previewDue(previewPaint, stride, active)) continue;
    const session = layout.session ?? layout.clipSession;
    if (session && !session.stopping) {
      if (session.previewLast && now - session.previewLast < 1000) {
        session.previewMs = (session.previewMs ?? 0) + now - session.previewLast;
        session.previewFrames = (session.previewFrames ?? 0) + 1;
      }
      session.previewLast = now;
    }
    const canvas = verticalWindowOpen(layout) ? layout.projector.context.canvas :
      session?.context.canvas ?? layout.cameraSession?.context.canvas;
    sizePreview(layout, programActive);
    draw(layout, layout.context, true, canvas);
    paintAlertHandle(layout);
  }
  if (!$('#plaza-walk-editor').hidden) plazaEditor.refresh();
}

function markFrame(session) {
  const now = performance.now();
  if (session.lastFrame !== undefined) {
    const gap = Math.round(now - session.lastFrame);
    if (gap >= 67 && session.stalls) session.stalls.push({ time: now, gap });
    if (gap >= 50 && session.stalls) session.logPauses=(session.logPauses??0)+1;
    if (gap >= 50) {
      session.pauses = (session.pauses ?? 0) + 1;
      // One late frame should not slow both previews for several seconds.
      if (gap >= 100 || now - session.lastPause < 1000) reducePreviewUntil = now + 2000;
      session.lastPause = now;
    }
    session.maxFrameGap = Math.max(session.maxFrameGap ?? 0, gap);
    session.recentFrameGap = Math.max(session.recentFrameGap ?? 0, gap);
  }
  session.lastFrame = now;
}

function drawFrame() {
  if (song) {
    const id = songMeter.value;
    const input = id === 'desktop' ? desktop : id && sources.find(source => source.id === id);
    songBars = updateSongBars(song, input?.meter, performance.now());
  }
  const frameStart = performance.now();
  intros.tick(frameStart);
  plaza.tick(frameStart, plazaPrograms);
  if (followerAlerts.tick(frameStart)) playAlertSound('followers', followerSound);
  coinJar.tick(frameStart);
  if (giftAlerts.tick(frameStart)) playAlertSound('giftAlerts', giftSound);
  tts.tick();
  try { direction.tick(frameStart); }
  catch (error) {
    direction.cancel();
    feedback('Se interrumpió la secuencia: ' + error.message, true);
  }
  const vertical = layouts.get('vertical');
  const horizontal = layouts.get('horizontal');
  const cameraActive = Boolean(vertical.cameraSession && !vertical.cameraSession.stopping);
  const programActive = hasProgramOutput(vertical) || hasProgramOutput(horizontal);
  devicesInProgram.advance(verticalWindowOpen(vertical));
  for (const layout of cameraActive || verticalWindowOpen(vertical) ? [vertical, horizontal] : [horizontal, vertical]) {
    const output = layout.session;
    const camera = layout.cameraSession;
    const clip = layout.clipSession;
    const recording = clip && !clip.stopping ? clip.context : null;
    const program = output && !output.stopping ? output.context : null;
    const largest = recording && recording.canvas.width > (program?.canvas.width ?? 0) ? recording : program;
    // Compose once at the largest active size, even for a 720p stream with a 1080p window.
    const cameraCanvas = camera && !camera.stopping ? camera.context.canvas : null;
    const windowFirst = verticalWindowOpen(layout) &&
      layout.resolution.width >= Math.max(largest?.canvas.width ?? 0, cameraCanvas?.width ?? 0);
    if (windowFirst) paintVerticalWindow(layout);
    const master = windowFirst ? layout.projector.context : largest;
    if (largest && !windowFirst) draw(layout, largest, false);
    // Keep the private surfaces for intros, resizing, legacy capture and window closure.
    const clean = windowFirst ? master.canvas : null;
    const directOutput = program && directRecordingSource(output, clean);
    const directClip = recording && directRecordingSource(clip, clean);
    if (program && program !== master && !directOutput)
      program.drawImage(master.canvas, 0, 0, program.canvas.width, program.canvas.height);
    if (recording && recording !== master && !directClip)
      recording.drawImage(master.canvas, 0, 0, recording.canvas.width, recording.canvas.height);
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
    // Copy the clean program to camera, window and independent stream before decorating a recording.
    if (!windowFirst) paintVerticalWindow(layout, largest?.canvas ?? cameraCanvas);
    if (recording) {
      paintRecordingIntro(clip);
      markFrame(clip);
      checks.output('Clip',layout.format,clip.lastFrame);
      if (directClip) clip.requestFrame(directClip);
      else clip.requestFrame?.();
    }
    if (program) {
      paintRecordingIntro(output);
      markFrame(output);
      checks.output('Salida',layout.format,output.lastFrame);
      if (directOutput) output.requestFrame(directOutput);
      else output.requestFrame?.();
    }
  }
  previewTick = (previewTick + 1) % 6;
  const streaming = isStreaming(horizontal) || isStreaming(vertical);
  const constrained = performance.now() < reducePreviewUntil || vertical.projector?.trace.protected();
  const concurrent = cameraActive || horizontal.session || vertical.session || horizontal.clipSession || vertical.clipSession;
  const stride = verticalWindowOpen(vertical) ? (constrained || concurrent || vertical.projector.ready ? 6 : 3) : previewStride(streaming, constrained,
    cameraActive || !(horizontal.session || vertical.session || horizontal.clipSession || vertical.clipSession));
  if (!document.hidden &&
      (!programActive || previewTick % stride === 0) && previewRequest === undefined) {
    previewRequest = requestAnimationFrame(() => paintPreviews(stride, programActive));
  }
  const now = performance.now();
  // A slightly late frame can resume immediately. Never accumulate catch-up work.
  nextFrame = Math.max(nextFrame + framePeriod, now);
  if (verticalWindowOpen(vertical) && vertical.projector.window && !vertical.projector.window.document.hidden) {
    scheduleProjector(vertical.projector, nextFrame - now);
    return;
  }
  setTimeout(drawFrame, Math.max(1, nextFrame - now));
}

// Keep the same presentation clock when a recording starts or stops.
// A covered or closed popup can stop receiving animation callbacks at any time.
function scheduleProjector(projector, delay) {
  const popup = projector.window;
  let callback, fired=false;
  const backup = setTimeout(() => {
    if (fired) return;
    fired=true;
    if (!popup.closed) popup.cancelAnimationFrame(callback);
    // A single delayed callback must not move the next second of video
    // onto an independent timer. Reacquire display phase on the next frame.
    projector.synced = false;
    drawFrame();
  }, delay + 10);
  const offset = popup.performance.timeOrigin - performance.timeOrigin;
  function refresh(timestamp) {
    if (fired) return;
    const deadline = projectorDeadline(nextFrame, timestamp + offset, !projector.synced);
    if (deadline === null) {
      callback = popup.requestAnimationFrame(refresh);
      return;
    }
    clearTimeout(backup);
    fired=true;
    projector.synced = true;
    nextFrame = deadline;
    drawFrame();
  }
  callback = popup.requestAnimationFrame(refresh);
}
setTimeout(drawFrame, framePeriod);

function canStartClip(layout) {
  return engineReady && !switchingScene && !layout.starting && !clipRunning(layout) &&
    !records(layout.session?.mode) && (Boolean(layout.program) || canStartVideo(layout));
}

function clipStatus(layout, text, state = '') {
  layout.clipStatus.textContent = text;
  layout.clipStatus.dataset.state = state;
}

async function startClip(layout) {
  const finish=layout.projector?.trace.mark();
  layout.clipStarting = true;
  clipStatus(layout, 'Iniciando clip…');
  updateSceneControls();
  updateOutputButtons();
  try {
    const episode = episodes.recording();
    await Promise.all([ensureAudio(), mixReady]);
    await beginOutput(layout, { clip: true, episode });
    finish?.(true,layout.clipSession?.prepared);
    clipStatus(layout, 'Grabando clip');
  } catch (error) {
    finish?.(false);
    clipStatus(layout, error.message, 'failed');
  } finally {
    layout.clipStarting = false;
    scheduleStandby(layout);
    updateSceneControls();
    updateOutputButtons();
  }
}

function failOutput(layout, session, error, camera, reason = 'capture') {
  const slot = camera ? 'cameraSession' : session.clip ? 'clipSession' : 'session';
  if (session !== layout[slot]) return;
  session.error = error || 'Falló la captura de la composición.';
  void endOutput(layout, slot, reason);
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
  }).catch(error => failOutput(layout, session, error.message, camera, 'transfer')).finally(() => { session.queued -= data.size; });
}

function paintRecordingIntro(session) {
  intros.paint(session.context,session.intro,streamTools.clock);
}

async function beginOutput(layout, starting, camera = false) {
  let prepared;
  let stream;
  let recorder;
  let output;
  let context;
  let fastCamera;
  const clip = Boolean(starting.clip);
  const mode = camera ? 'camera' : clip ? 'record' : layout.mode.value;
  const owner=layout.program?.scene ?? currentScene();
  const intro=records(mode) || (mode==='stream' && owner.introOptions?.live) ? introFor(owner,episodes.prepared()) : null;
  if (mode==='stream' && intro) intro.enabled=true;
  let introBus,programFeed;
  const slot = camera ? 'cameraSession' : clip ? 'clipSession' : 'session';
  const settings = currentScene().outputs[layout.format];
  if (!(clip && layout.program) && !visibleVideo(layout)) {
    throw new Error('Agrega o conecta una fuente de video visible.');
  }
  try {
    const destinations = ['stream', 'both'].includes(mode) ? await streamDestinations.resolve(settings.destinations) : [];
    if (starting.cancelled) return;
    starting.twitchChat = destinations.some(destination => destination.platform === 'twitch');
    const lowerStreamResolution = destinations.length > 0 && settings.streamQuality === '720';
    const videoQuality = camera || (mode === 'stream' && lowerStreamResolution) ? 720 :
      Number(clip && layout.program ? layout.program.scene.outputs[layout.format].quality : layout.quality.value);
    const longSide = videoQuality === 720 ? 1280 : 1920;
    const cameraMime = 'video/mp4;codecs=avc1';
    const cameraMp4 = camera && MediaRecorder.isTypeSupported(cameraMime);
    const portrait=layout.format==='vertical';
    if (mode==='record' && !camera) {
      if (starting.warm && starting.warm.canvas.width===(portrait?videoQuality:longSide) &&
          starting.warm.canvas.height===(portrait?longSide:videoQuality)) {
        prepared=starting.warm;
        starting.warm=null;
      } else if (portrait) prepared=await standby.take(videoQuality,longSide);
      else if (!clip && dualStandby.ready) prepared=await dualStandby.take(longSide,videoQuality);
    }
    const canvas = prepared?.canvas ?? document.createElement('canvas');
    if (!prepared) {
      canvas.width = layout.format === 'vertical' ? videoQuality : longSide;
      canvas.height = layout.format === 'vertical' ? longSide : videoQuality;
    }
    context = canvas.getContext('2d', { alpha: false });
    if (verticalWindowOpen(layout) && layout.projector.context.canvas.width===canvas.width)
      context.drawImage(layout.projector.context.canvas,0,0);
    else draw(layout, context, false);
    if (camera) {
      // Send each encoded frame as it arrives. MP4 fragments can arrive in
      // bursts longer than the virtual camera's playout buffer.
      const createEncoder = await createCameraEncoder();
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
    stream = new MediaStream();
    let videoTrack;
    if (intro?.enabled && owner.introOptions?.track) {
      introBus=audio.createMediaStreamDestination();
      programFeed=audio.createMediaStreamSource(layout.recordBus.stream);
      programFeed.connect(introBus);
      stream.addTrack(introBus.stream.getAudioTracks()[0]);
    } else if (!camera) stream.addTrack(layout.recordBus.stream.getAudioTracks()[0].clone());
    const captureOptions = camera ? {} : { audioBitsPerSecond:192000 };
    const videoBitsPerSecond = captureBitrate(videoQuality, records(mode));
    const useMp4 = cameraMp4 || (!camera && MediaRecorder.isTypeSupported(avcCaptureMime));
    if (mode==='record' && !camera && (starting.dual || verticalWindowOpen(layouts.get('vertical')))) {
      recorder=prepared?.recorder.bindAudio(stream.getAudioTracks()[0]) ??
        await measurePreparation(canvas,()=>localRecorder(canvas,stream.getAudioTracks()[0],videoBitsPerSecond));
      if (starting.cancelled) throw new Error('Inicio cancelado.');
    }
    // WebCodecs reads the canvas directly. Only MediaRecorder needs a second capture.
    if (!recorder) {
      [videoTrack] = canvas.captureStream(0).getVideoTracks();
      if (typeof videoTrack.requestFrame !== 'function') {
        videoTrack.stop();
        [videoTrack] = canvas.captureStream(programFps).getVideoTracks();
      }
      stream.addTrack(videoTrack);
    }
    if (!recorder && useMp4) {
      try {
        recorder = new MediaRecorder(stream, { ...captureOptions, mimeType: camera ? cameraMime : avcCaptureMime, videoBitsPerSecond, videoKeyFrameIntervalDuration: 1000 });
      } catch {}
    }
    const input = recorder?.requestFrame ? 'avc-pcm' : recorder ? 'mp4' : 'webm';
    recorder ??= new MediaRecorder(stream, { ...captureOptions, mimeType: camera ? 'video/webm;codecs=vp8' : mimeType, videoBitsPerSecond });
    output = await request('output', 'POST', { format: layout.format, quality: videoQuality, record: ['record', 'both'].includes(mode), camera,
      episode: ['record', 'both'].includes(mode) ? starting.episode : undefined,
      streamQuality: lowerStreamResolution ? 720 : undefined,
      streamBitrate: destinations.length && settings.streamBitrate ? Number(settings.streamBitrate) : undefined,
      input,
      targets: destinations.map(destination => destination.url),
      platforms: destinations.map(destination => destination.platform) });
    // A stop can arrive while FFmpeg is preparing the GPU. Never start a
    // recorder or send a first fragment after the operator cancelled.
    if (starting.cancelled) throw new Error('Inicio cancelado.');
    if (output.state === 'failed') throw new Error(output.message || 'No se pudo iniciar el codificador.');
    const session = { ...output, mode, clip, recorder, stream, context, prepared:!!prepared?.ready && recorder===prepared.recorder,
      requestFrame: recorder.requestFrame ?? videoTrack.requestFrame?.bind(videoTrack),
      twitchChat: starting.twitchChat,
      names: destinations.map(destination => destination.name), queued: 0, sequence: 0, sending: Promise.resolve() };
    layout[slot] = session;
    session.stopped = new Promise(done => recorder.addEventListener('stop', done, { once: true }));
    session.listeners=new AbortController();
    const {signal}=session.listeners;
    recorder.addEventListener('dataavailable', ({ data }) => sendOutputChunk(layout, session, data, camera),{signal});
    recorder.addEventListener('error', event => failOutput(layout, session, event.error?.message, camera),{signal});
    Object.assign(session,{introBus,programFeed});
    if (intro?.enabled) intros.begin(owner,intro.subtitle,session,layout);
    recorder.start(camera ? 80 : 300);
    if (!camera && !clip) {
      for (const input of [layout.mode, layout.quality, layout.streamQuality, layout.streamBitrate]) input.disabled = true;
      streamDestinations.render(layout, settings, true);
      layout.stop.hidden = false;
    }
  } catch (error) {
    intros.finish(layout[slot]?.intro,false);
    programFeed?.disconnect();
    fastCamera?.close();
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    recorder?.close?.();
    if (prepared?.recorder!==recorder) prepared?.recorder.close();
    stream?.getTracks().forEach(track => track.stop());
    if (output) await request(`output/${output.id}/stop`, 'POST', { reason: starting.cancelled ? 'cancel' : 'startup' }).catch(() => {});
    layout[slot] = null;
    throw error;
  }
}

async function endOutput(layout, slot, reason) {
  const camera = slot === 'cameraSession';
  const clip = slot === 'clipSession';
  const report = (text, state = '') => clip ? clipStatus(layout, text, state) : outputStatus(layout, text, state, camera);
  const session = layout[slot];
  if (!session || session.stopping) return;
  if (clip) layout.projector?.trace.mark(true);
  session.stopping = true;
  intros.finish(session.intro,false);
  session.programFeed?.disconnect();
  if (!camera && !clip) layout.stop.disabled = true;
  report(camera ? 'Deteniendo cámara…' : clip ? 'Guardando clip…' : 'Finalizando…');
  updateOutputButtons();
  try {
    session.keepEncoder=session.mode==='record' && !!session.recorder?.rearm && verticalWindowOpen(layouts.get('vertical'));
    await drainOutput(session);
    const result = await request(`output/${session.id}/stop`, 'POST', {
      reason,
      maxFrameGap: session.maxFrameGap, inputBacklog: session.inputBacklog, pauses: session.pauses ?? 0,
      previewFps: session.previewMs ? session.previewFrames * 1000 / session.previewMs : undefined,
      displayFps: session.displayMs ? session.displayFrames * 1000 / session.displayMs : undefined
    });
    if (session.error || result.state !== 'finished') throw new Error(session.error || result.message || 'Salida interrumpida.');
    const failed = result.failedTargets?.map(index => session.names[index]).filter(Boolean) ?? [];
    const completion = result.file ? `Guardado: ${result.file}` :
      session.mode === 'camera' ? 'Cámara virtual detenida.' : 'Transmisión finalizada.';
    report(failed.length ? `${completion} · Fallaron: ${failed.join(', ')}.` : completion, failed.length ? 'failed' : '');
  } catch (error) {
    report(error.message, 'failed');
  } finally {
    session.stream?.getTracks().forEach(track => track.stop());
    session.fastCamera?.close();
    session.listeners?.abort();
    const v=layouts.get('vertical'), h=layouts.get('horizontal');
    const reserve=layout===v ? standby : dualStandby;
    const eligible=session.keepEncoder && !session.error && v.projector?.ready && verticalWindowOpen(v) &&
      (layout===v || (!v.projector.native && h.mode.value==='record' && v.mode.value==='record' &&
        (!v.session || v.session.stopping || v.session.mode==='record') && !clipRunning(v) && !cameraRunning(v)));
    if (!eligible || !reserve.offer(session.context.canvas,session.recorder)) session.recorder?.close?.();
    layout[slot] = null;
    scheduleStandby(layout);
    if (!hasProgramOutput(layout)) { layout.program = null; programContent.sweep(); }
    if (!camera && !clip) {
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
      if (session.recorder && session.recorder.state !== 'inactive') session.recorder.stop(session.keepEncoder);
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

function stopOutput(layout, camera, reason) {
  const starting = camera ? layout.cameraStarting : layout.starting;
  if (starting) {
    if (starting.cancelled) return;
    starting.cancelled = true;
    starting.cancelCountdown?.();
    outputStatus(layout, 'Cancelando inicio…', '', camera);
    updateOutputButtons();
  } else void endOutput(layout, camera ? 'cameraSession' : 'session', reason);
}

function toggleCamera(layout) {
  if (cameraRunning(layout)) return stopOutput(layout, true, 'camera');
  if (!canStartVideo(layout)) return;
  layout.cameraStarting = { cancelled: false };
  outputStatus(layout, 'Iniciando cámara…', '', true);
  updateSceneControls();
  updateOutputButtons();
  void startFormat(layout, undefined, true);
}

// Initialize the browser's video encoder with blank frames only. No user tracks or disk writes.
function warmVideo(layout) {
  let stream, recorder, timer;
  const stop = () => {
    clearInterval(timer);
    if (recorder?.state === 'recording') recorder.stop();
    stream?.getTracks().forEach(track => track.stop());
  };
  try {
    if (!records(layout.mode.value) || [...layouts.values()].some(l => l.session || cameraRunning(l) || verticalWindowOpen(l)) ||
        !MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')) return stop;
    const canvas = document.createElement('canvas');
    const short = Number(layout.quality.value), long = short === 1080 ? 1920 : 1280;
    canvas.width = layout.format === 'vertical' ? short : long;
    canvas.height = layout.format === 'vertical' ? long : short;
    const ctx = canvas.getContext('2d', { alpha:false });
    stream = canvas.captureStream(10);
    recorder = new MediaRecorder(stream, { mimeType: 'video/mp4;codecs=avc1' });
    recorder.onerror = stop;
    recorder.start();
    timer = setInterval(() => ctx.fillRect(0, 0, canvas.width, canvas.height), 100);
  } catch { stop(); }
  return stop;
}

function countdown(layout, starting, deadline) {
  const counter = layout.element.querySelector('.rec-count');
  const stopWarmup = warmVideo(layout);
  const warmup = setTimeout(stopWarmup, 4500);
  return new Promise(resolve => {
    let timer;
    const finish = () => {
      clearTimeout(warmup);
      stopWarmup();
      clearTimeout(timer);
      counter.hidden = true;
      starting.countdown = false;
      delete starting.cancelCountdown;
      if (!starting.cancelled) outputStatus(layout, 'Iniciando…');
      updateOutputButtons();
      resolve();
    };
    starting.cancelCountdown = finish;
    function tick() {
      const remaining = deadline - performance.now();
      if (remaining <= 0) return finish();
      const seconds = Math.ceil(remaining / 1000);
      counter.textContent = seconds;
      counter.hidden = false;
      outputStatus(layout, 'Inicio en ' + seconds + ' s');
      timer = setTimeout(tick, Math.max(1, remaining - (seconds - 1) * 1000));
    }
    tick();
  });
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
  const delayed = recDelay.checked && outputs.some(layout => records(layout.mode.value));
  const deadline = performance.now() + 5000;
  for (const layout of outputs) {
    layout.starting = { cancelled: false, episode: episodes.recording(), countdown: delayed, dual:outputs.length===2 };
    syncOutput(layout, true);
    outputStatus(layout, 'Iniciando…');
  }
  updateSceneControls();
  updateOutputButtons();
  // A cold second encoder can block the first recording's hardware queue.
  // Prepare both before either clock starts, only for a local recording pair.
  let warmup;
  if (outputs.length===2 && outputs.every(layout=>layout.mode.value==='record') &&
      verticalWindowOpen(layouts.get('vertical'))) {
    warmup=Promise.all(outputs.map(async layout=>{
      const owner=layout.starting;
      const portrait=layout.format==='vertical';
      const quality=Number(layout.quality.value), longSide=quality===720?1280:1920;
      const [width,height]=portrait?[quality,longSide]:[longSide,quality];
      const reserve=portrait?standby:dualStandby;
      try {
        const value=await (reserve.take(width,height) ?? prepareSurface(width,height));
        if (owner.cancelled || layout.starting!==owner) value?.recorder.close();
        else owner.warm=value;
      } catch { /* beginOutput retains the ordinary fallback. */ }
    }));
  }
  const audioReady = Promise.all([ensureAudio(), mixReady, warmup]);
  void Promise.all(outputs.map(layout => {
    const ready = delayed ? Promise.all([audioReady, countdown(layout, layout.starting, deadline)]) : audioReady;
    return startFormat(layout, ready);
  })).then(() => {
    const started = outputs.filter(layout => layout.session && !layout.session.stopping);
    if (started.length) direction.fire('start', new Set(started.map(layout => layout.format)));
  });
}

async function startFormat(layout, audioReady, camera = false) {
  const slot = camera ? 'cameraStarting' : 'starting';
  const starting = layout[slot];
  try {
    await audioReady;
    if (!starting.cancelled) await beginOutput(layout, starting, camera);
  } catch (error) {
    starting.cancelCountdown?.();
    if (!starting.cancelled) outputStatus(layout, error.message, 'failed', camera);
  } finally {
    starting.warm?.recorder.close();
    starting.warm=null;
    layout[slot] = null;
    if (starting.cancelled) {
      if (camera ? layout.cameraSession : layout.session) void endOutput(layout, camera ? 'cameraSession' : 'session', 'cancel');
      else outputStatus(layout, 'Inicio cancelado.', '', camera);
    }
    syncOutput(layout, true);
    updateSceneControls();
    updateOutputButtons();
  }
}

function directClick(event) {
  // Keyboard activation has detail 0. Ignore scripted events and the second click of a double-click.
  return event.isTrusted && event.button === 0 && event.detail === 1 && !!event.pointerType;
}

function allowOutputClick(event, outputs) {
  return directClick(event) || !outputs.some(layout => records(layout.session?.mode ?? layout.mode.value));
}

for (const button of outputButtons) {
  button.addEventListener('click', event => {
    const action = outputAction(button);
    if (!action.enabled || !allowOutputClick(event, action.stopping ? action.stop : action.start)) return;
    const reason = button.dataset.output === 'both' ? 'both' : 'single';
    if (action.stopping) action.stop.forEach(layout => stopOutput(layout, false, reason));
    else startOutputs(action.start);
  });
}

// Keep physical input delivery separate from desktop capture and encoder cadence.
function displayRates(layout, session, deviceRates) {
  const layers = layout.program?.layers ?? ordered(layout.format);
  const now = performance.now();
  session.samples ??= new WeakMap();
  const details = [];
  for (const layer of layers) {
    const source = layer.source ?? layer;
    if (!(layer.box ?? source.boxes[layout.format]).visible) continue;
    const media = source.media;
    const device = source.kind === 'device';
    if (!media?.srcObject || (!device && !['screen','multimedia'].includes(source.kind))) continue;
    const track = media.srcObject.getVideoTracks()[0];
    if (!track) continue;
    const stats=track.stats;
    const quality=media.getVideoPlaybackQuality?.();
    const frames = stats?.deliveredFrames ?? stats?.totalFrames ?? quality?.totalVideoFrames;
    if (!Number.isFinite(frames)) continue;
    const previous = session.samples.get(track);
    // A detached video may skip display even when drawImage consumes its frames.
    const dropped=stats?.discardedFrames;
    session.samples.set(track, { frames, now, dropped });
    if (!previous || now <= previous.now || now - previous.now > 5000 || frames < previous.frames) continue;
    const elapsed = now - previous.now;
    if (!device) {
      session.displayFrames = (session.displayFrames ?? 0) + frames - previous.frames;
      session.displayMs = (session.displayMs ?? 0) + elapsed;
    }
    const fps = Math.round(1000 * (frames - previous.frames) / elapsed);
    if (device) deviceRates?.push(1000*(frames-previous.frames)/elapsed);
    const lost=dropped-previous.dropped;
    if (deviceRates && device && lost>0) session.videoDrops=(session.videoDrops??0)+lost;
    details.push(`${device ? 'Entrada USB/cámara' : 'Captura'} ${media.videoWidth}×${media.videoHeight} · ${fps} fps`+
      (lost>0?' · '+lost+' descartados en la entrada':''));
  }
  return details;
}

function pollOutput(layout, slot = 'session') {
  const camera = slot === 'cameraSession';
  const session = layout[slot];
  if (!session || session.stopping || session.polling) return;
  session.polling = true;
  void request(`output/${session.id}`).then(result => {
    if (layout[slot] !== session || session.stopping) return;
    if (result.state === 'active') {
      session.measuredFps = camera ? result.cameraFps : result.fps;
      if (session.clip) return;
      const failed = result.failedTargets?.map(index => session.names[index]).filter(Boolean) ?? [];
      const active = failed.length === session.names.length && session.mode === 'both' ? 'Grabando' :
        { record: 'Grabando', stream: 'Transmitiendo', both: 'Grabando y transmitiendo', camera: 'OBS Virtual Camera activa' }[session.mode];
      const details = [active];
      if (!camera && session.mode !== 'record' && failed.length < session.names.length) {
        details.push('RTMP · ' + voice.route(microphone));
      }
      if (!camera) details.push(...displayRates(layout, session));
      if (result.streamQuality) details.push(`${result.streamQuality}p${programFps}`);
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
      void endOutput(layout, slot, 'encoder');
    }
  }).catch(() => {}).finally(() => { session.polling = false; });
}

setInterval(() => {
  const priority = [...layouts.values()].some(l => isStreaming(l) || l.cameraSession)
    || performance.now() < reducePreviewUntil;
  for (const layout of layouts.values()) {
    layout.element.querySelector('.preview-priority').hidden = !priority || !hasProgramOutput(layout);
    pollOutput(layout);
    pollOutput(layout, 'clipSession');
  }
  pollOutput(layouts.get('vertical'), 'cameraSession');
}, 1800);

window.addEventListener('beforeunload', event => {
  clearTimeout(saveTimer);
  saveNow();
  if ([...layouts.values()].some(anyCapture)) event.preventDefault();
});
window.addEventListener('pagehide', () => {
  saveNow();
  voice.detach();
  releaseCaptures();
  layouts.get('vertical').projector?.close();
});

$('#ep-legacy').onclick=async()=>{
  try {
    const previous=await loadPreviousEpisodes();
    if (!previous.length) return notifyUser('Este perfil no tiene episodios guardados antes de 1.7.');
    if (!await confirmAction('¿Añadir '+previous.length+' episodios como copias sin reemplazar los actuales?')) return;
    const copies=previous.map(item=>({...item,id:crypto.randomUUID(),title:item.title+' (recuperado)',cursor:null,recordName:''}));
    $('#ep-search').value='';
    episodes.restore([...copies,...episodes.serialize()]);
    queueSave();
  } catch(error) { feedback('No se pudo leer la copia local. '+error.message,true); }
};
let initialScene;
try {
  const [project, media] = await Promise.all([loadProject(), loadMedia()]);
  songLines.value = String([0,1,2,3].includes(project?.songLines) ? project.songLines : 1);
  songCaption.value = typeof project?.songCaption === 'string' ? project.songCaption.slice(0,30) : '';
  placement.value = project?.songPlacement === 'next' ? 'next' : 'end';
  songLayout.value = project?.songLayout === 'separate' ? 'separate' : 'combined';
  songContent.value = ['approved','youtube','none'].includes(project?.songContent) ? project.songContent : 'both';
  refreshMusicControls();
  songRequests.restore(project?.songRequests,project?.songRequestsChat);
  liveGoals.restore(project?.goals);
  initialScene = project?.sceneId;
  newsSubtitle.value = typeof project?.newsSubtitle === 'string' ? project.newsSubtitle.slice(0, newsSubtitle.maxLength) : '';
  microphoneEnabled = project?.microphoneEnabled ?? true;
  peakLimit.value = peakThreshold = Number.isFinite(project?.peakLimit) ? clamp(project.peakLimit, -60, -.1) : -3;
  if (Number.isFinite(project?.desktopLevel)) desktop.level = clamp(project.desktopLevel, 0, 100);
  updateDesktop();
  voice.restore(project?.voice);
  for (const asset of media) {
    if (asset.file) {
      asset.file = normalizeVideo(asset.file);
      asset.type = asset.file.type || asset.type;
    }
    library.set(asset.id, asset);
  }
  followerSound.configure(project?.followerSound ?? {});
  giftSound.configure(project?.giftSound ?? {});
  const legacyMusicScene = project?.scenes?.find(scene => scene.id === initialScene) ?? project?.scenes?.[0];
  for (const scene of project?.scenes ?? []) {
    scene.outputs ??= defaultOutputs();
    scene.music ??= scene === legacyMusicScene ? structuredClone(project.music ?? {}) : {};
    scene.streamTools ??= structuredClone(project.streamTools ?? {});
    if (scene.outputs.vertical?.mode === 'camera') scene.outputs.vertical.mode = 'off';
    scenes.set(scene.id, scene);
  }
  for (const scene of project?.sceneTrash??[]) if (!scenes.has(scene.id)) sceneTrash.set(scene.id,scene);
  streamDestinations.restore(project?.destinations);
  streamDestinations.migrate(scenes.values());
  void chatWidget.restore(project?.chat);
  tts.restore(project?.tts);
  soundboard.restore(project?.sounds);
  direction.restore(project?.direction);
  episodes.restore(project?.episodes);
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
// Restore the queue and its moderation setting before accepting live messages.
let extensionMonitor;
function selectChatReader() {
  if (tiktokChat.direct) return;
  extensionMonitor ??= liveMonitor(request, item => {
    if (!tiktokChat.direct && (!tiktokChat.external || item.follow || item.join)) return chatWidget.live(item);
  }, data => { if (!tiktokChat.direct) liveGoals.report(data); });
}
$('#live-source').addEventListener('change', selectChatReader);
selectChatReader();
const liveConnected = () => tiktokChat.activeDirect || (!tiktokChat.direct && extensionMonitor?.());
const kickConnected = liveMonitor(request, chatWidget.kick, null, 'kick');
let launchScene;
if (restored && location.hash.startsWith('#vertical=')) {
  const id=location.hash.slice(10);
  history.replaceState(null,'',location.pathname+location.search);
  try {
    const {scene}=await request('projector-launch','POST',{id});
    const matches=[...scenes.values()].filter(s=>s.outputs.vertical.enabled && searchable(s.name.trim())===searchable(scene));
    if (matches.length===1) launchScene=matches[0];
    else { projectorSample({event:'missing'}); feedback('No se encontró una única escena vertical con ese nombre.',true); }
  } catch(error) { feedback(error.message,true); }
}
await switchScene(launchScene?.id ?? (scenes.has(initialScene) ? initialScene : scenes.keys().next().value));
if (launchScene && currentScene()===launchScene) {
  projectorSample({event:'scene'});
  void openVerticalWindow(layouts.get('vertical'),true);
}
if (microphoneEnabled) void startMic();

try {
  const info = await request('info');
  layouts.get('vertical').cleanButton.hidden = !info.canLaunchApps;
  layouts.get('vertical').gpuButton.hidden = !info.canLaunchApps;
  for (const button of appButtons) button.disabled = !info.canLaunchApps;
  const appStatus = $('#app-status');
  appStatus.textContent = info.canLaunchApps ? '' : info.canLaunchApps === false ?
    'Estos accesos requieren Windows.' : 'Broadcast sigue usando un servidor anterior. Cierra la consola de Broadcast y vuelve a abrir Start Broadcast.cmd.';
  $('#recordings').textContent = `Carpeta predeterminada: ${info.recordings}`;
  $('#ep-folder').placeholder = info.recordings;
  $('#ep-browse').hidden = !info.canLaunchApps;
  engineReady = info.available && typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mimeType);
  $('#engine').textContent = !info.available ? 'FFmpeg no disponible' : engineReady ? (info.encoder ?? 'FFmpeg listo') : 'Abre Broadcast en Chrome o Edge';
} catch (error) {
  $('#engine').textContent = 'Servidor no disponible';
  $('#app-status').textContent = 'No pude comprobar los accesos. Recarga Broadcast para restablecer la sesión.';
  feedback(error.message, true);
}
updateOutputButtons();
