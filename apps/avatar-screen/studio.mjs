import {
  backgroundFadeDuration, backgroundOverflow, backgroundVideoReady, formatTimer, isBunuelo, renderAvatarWindow,
  sceneLayerOrder, tickerDistanceAt, timerRemaining, wheelOptionCountIsValid, wheelOptions
} from "./scene.mjs";
import { createBlinkFilter, measureFace, measureHands, neutral, poseForAvatar, smoothFace, voiceJaw } from "./motion.mjs";
import { publishAvatar } from "./link-publisher.mjs";
import { sequenceEditor } from "./sequence-editor.mjs";
import { forms, studioSequences, asPower, tikfinity } from "./likes.mjs";
import { transformations } from "./transformations.mjs";
import { accessoryEditor, accessoryEffects } from "./accessories.mjs";
import { setupNavigation } from "./navigation.mjs";
import { setupFavorites } from "./favorites.mjs";
import { setupLanguage, translatePanel, t } from "./i18n.mjs";
// Direct imports also let a server started before the update serve both dictionaries.
import {} from "./es.mjs";
import {} from "./en.mjs";

const visionUrl = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
const modelUrl = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const handsModelUrl = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const faceHoldDelay = 220;
const faceConfirmationFrames = 3;
const fullRateInterval = 1000 / 60;
const previewInterval = 1000 / 30;
const captureProfiles = {
  balanced: { units: 120, interval: previewInterval },
  smooth: { units: 120, interval: fullRateInterval },
  light: { units: 80, interval: previewInterval }
};
const element = (id) => document.getElementById(id);
const canvas = element("stage");
const sceneSelection = element("scene-selection");
const sceneGroup = element("scene-group");
const sceneMarquee = element("scene-marquee");
const groupCount = element("scene-group-count");
const layerChoice = element("scene-layer");
const layerButtons = Array.from(document.querySelectorAll("[data-layer-move]"));
const ctx = canvas.getContext("2d", { alpha: false });
const webcam = element("webcam");
const cameraButton = element("camera");
const centerButton = element("center");
const demo = element("demo");
const tracking = element("tracking");
const trackHands = element("track-hands");
const character = element("character");
let storage;
try { storage = window.localStorage; } catch {}
const sequences = studioSequences(storage).map(s => ({
  platform: "TikTok", unit: s.event, priority: 0, enabled: true, ...s
}));
const engine = transformations(sequences);
let noTransformation = false;
try { noTransformation = storage?.getItem("avatar-no-transformation") === "1"; } catch {}
const powerMode = element("power-mode");
const selected = sequenceEditor(sequences, engine, storage, () => receive());
const celestial = {};
let progress, winner, sample = {}, tikTotal;
const tikfinityToggle = element("tikfinity");
const extensionToggle = element("broadcast-likes");
const extensionStatus = element("broadcast-likes-status");
const publisherToken = document.querySelector('meta[name="avatar-publisher"]')?.content;
let extensionPoll, extensionExact = false;
const liveLikes = tikfinity(total => {
  tikTotal = total;
  receive();
}, status => {
  element("tikfinity-status").textContent = status;
  element("tikfinity-controls").dataset.connected = String(status === "Connected");
  celestial.tikfinity = status === "Connected";
  showPower(true);
});
function receive() {
  const now = performance.now();
  if (tikfinityToggle.checked) engine.receive("TikTok", "likes", "tikfinity", tikTotal, now);
  if (extensionToggle.checked) {
    const { session, total, coins, direct, kick } = sample;
    if (/^[a-f0-9-]{36}$/.test(session)) {
      if (total < 1e9) engine.receive("TikTok", "likes", session, total, now);
      if (direct) engine.receive("TikTok", "coins", session, coins, now);
    }
    if (kick) engine.receive("Kick", "messages", kick.session, kick.total, now);
  }
  showPower(true);
}
function source(item) {
  if (item.event === "amount") return "Pago no disponible · " + item.unit;
  if (item.platform === "Kick") return sample.kick ? "Kick · chat" : "Kick · chat no disponible";
  if (item.event === "coins") return sample.direct && Number.isSafeInteger(sample.coins) ?
    "TikTok · monedas verificadas" : "TikTok · monedas no disponibles";
  if (tikfinityToggle.checked) return celestial.tikfinity ? "TikFinity" : "TikFinity · esperando";
  return !extensionToggle.checked ? "Simulador local" :
    extensionExact ? "TikTok · MasterRec" : "TikTok · esperando likes exactos";
}
async function pollExtension(controller) {
  const { signal } = controller;
  let next = {};
  try {
    const response = await fetch("/broadcast-link/likes", {
      headers: { "x-avatar-publisher": publisherToken }, signal
    });
    if (response.ok) next = await response.json();
  } catch {}
  if (signal.aborted) return;
  const unchanged = sample.session === next.session && sample.total === next.total &&
    sample.direct === next.direct && sample.coins === next.coins &&
    sample.kick?.session === next.kick?.session && sample.kick?.total === next.kick?.total;
  sample = next;
  extensionExact = Number.isSafeInteger(sample.total) && sample.total >= 0 && sample.total < 1e9;
  extensionStatus.textContent = extensionExact ? (sample.direct ? "TikTok direct · exact likes" : "MasterRec · exact likes") :
    Number.isSafeInteger(sample.estimate) ? "MasterRec · ≈" + sample.estimate + " (estimate)" :
    sample.kick ? "Kick · chat" : sample.session ? "Waiting for exact likes" : "Waiting for Broadcast";
  if (extensionExact) extensionStatus.textContent += " · " + sample.total;
  if (!unchanged) receive();
  setTimeout(() => { if (!signal.aborted) void pollExtension(controller); }, 1000);
}
function stopExtension() {
  extensionToggle.checked = false;
  extensionPoll?.abort();
  extensionPoll = undefined;
  sample = {};
  extensionExact = false;
  extensionStatus.textContent = "Off";
  showPower(true);
}
tikfinityToggle.checked = false;
tikfinityToggle.onchange = () => {
  if (tikfinityToggle.checked) {
    stopExtension();
    liveLikes.connect();
  } else liveLikes.disconnect();
};
extensionToggle.onchange = () => {
  if (extensionToggle.checked) {
    tikfinityToggle.checked = false;
    liveLikes.disconnect();
    showPower(true);
    extensionPoll = new AbortController();
    void pollExtension(extensionPoll);
  } else stopExtension();
};
window.addEventListener("pagehide", () => {
  tikfinityToggle.checked = false;
  stopExtension();
  liveLikes.disconnect();
});
powerMode.onchange = () => runPower(powerMode.value);
function nextGoal() {
  return progress.nextGoal ?? progress.currentGoal;
}
function showPower(notify = false) {
  const item = selected();
  progress = engine.read(item.id);
  const previous = celestial.appearance;
  const winningId = noTransformation ? undefined : engine.winner(sequences);
  winner = sequences.find(s => s.id === winningId);
  const active = winner ? engine.read(winner.id) : { total: 0, phase: 0, startedAt: null };
  celestial.power = asPower(active);
  celestial.effects = active.current;
  celestial.appearance = active.phase ? Math.max(1, forms.indexOf(active.current.form)) : 0;
  const goal = nextGoal();
  element("active-form").textContent = active.phase ? forms[celestial.appearance] : baseName();
  powerMode.value = noTransformation ? "none" : progress.manual ? "form:" + progress.phase : "auto";
  powerMode.options[1].text = "Manual · " + baseName();
  element("like-count").value = progress.total + " / " + goal + " " + item.unit + (progress.phase && item.enabled && !noTransformation ? " · Active" : "");
  element("like-progress").max = goal;
  element("like-progress").value = progress.total;
  element("like-progress").ariaLabel = item.unit;
  element("sequence-source").textContent = source(item) + (winner ? " · On screen: " + winner.name : "") +
    (progress.nextGoal === null ? " · Complete" : " · Next: " + progress.nextGoal);
  document.querySelector('[data-power="reset"]').textContent = "Reset " + item.unit;
  document.querySelector('[data-power="transform"]').disabled = !!progress.phase || !item.enabled;
  for (const option of powerMode.options) option.disabled = !item.enabled && option.value.startsWith("form:");
  for (const button of document.querySelectorAll(".like-actions [data-power]")) button.disabled = !item.enabled;
  extensionStatus.dataset.exact = String(extensionExact);
  if (notify) {
    if (previous !== celestial.appearance) syncCharacterControls();
    broadcastPublisher.refresh?.();
  }
}
function runPower(command) {
  const item = selected();
  if (command === "none" || command === "auto" || (item.enabled && (command.startsWith("form:") || command === "transform"))) {
    noTransformation = command === "none";
    try { storage?.setItem("avatar-no-transformation", noTransformation ? "1" : "0"); } catch {}
    if (noTransformation || !item.enabled) return showPower(true);
  }
  if (!item.enabled && command !== "reset") return;
  const action = ["1", "10", "99", "1000"].includes(command) ? progress.total + Number(command) : command;
  engine.dispatch(item.id, action, performance.now());
  showPower(true);
}
for (const button of document.querySelectorAll("[data-power]")) {
  button.onclick = () => {
    if (button.dataset.power === "reset" && !confirm(t("power.confirmReset", { unit: ["likes", "coins", "messages"].includes(selected().unit) ? t("unit." + selected().unit) : selected().unit }))) return;
    runPower(button.dataset.power);
  };
}
showPower();
let currentPieces, previewLayers;
const pieceEffects = accessoryEffects(() => setAccessories(currentPieces));
const selectAccessories = accessoryEditor((pieces, override) => {
  if (override) pieceEffects.clear(override === "*" ? undefined : override);
  const changed = celestial.wings !== pieces.wings.visible || celestial.halo !== pieces.halo.visible;
  setAccessories(pieces);
  if (changed) broadcastPublisher.refresh?.();
}, {
  snapshot: graphicFlips,
  apply(flips) {
    const owner = sceneOwner;
    const previous = this.snapshot();
    const changed = graphics.filter(name => flips[name] && ["flipX", "flipY"].some(axis =>
      previous[name][axis] !== (flips[name][axis] === true)));
    if (!changed.length) return;
    rememberUndo(() => {
      for (const name of changed) applyWidgetData(previous[name], name, owner);
    });
    for (const name of changed) applyWidgetData({
      flipX: flips[name].flipX === true, flipY: flips[name].flipY === true
    }, name, owner);
  }
}, t);
function setAccessories(pieces) {
  celestial.wings = pieces.wings.visible;
  celestial.halo = pieces.halo.visible;
  currentPieces = pieces;
  celestial.layers = pieceEffects.layers(pieces);
  previewLayers = pieceEffects.hasPreview() ? pieceEffects.layers(pieces, true) : null;
}
const keepScene = element("keep-scene");
let sceneOwner;
const captureFormat = element("capture-format");
const captureQuality = element("capture-quality");
const liveMode = element("live-mode");
const handsStatus = element("hands");
const micButton = element("mic-sync");
const micStatus = element("mic-status");
const avatarWindowButton = element("avatar-window");
const captureStatus = element("capture-status");
const actionsWindowButton = element("actions-window");
const actionsWindowStatus = element("actions-window-status");
const fullscreen = element("fullscreen");
const backgroundFile = element("background-file");
const backgroundChoice = element("background-choice");
const backgroundZoom = element("background-zoom");
const backgroundScale = element("background-scale");
const backgroundReset = element("background-reset");
const backgroundRemove = element("background-remove");
const backgroundEarlier = element("background-earlier");
const backgroundLater = element("background-later");
const backgroundStatus = element("background-status");
const backgroundSlideshow = element("background-slideshow");
const backgroundInterval = element("background-interval");
const tickerControls = Object.fromEntries(
  ["messages", "enabled", "paused", "speed", "direction", "size", "width", "height", "x", "y", "color", "background"]
    .map((name) => [name, element(`ticker-${name}`)])
);
const widgetBoard = element("widget-board");
const widgetUndo = element("widget-undo");
const widgetEditor = element("widget-editor");
const widgetEditorTitle = element("widget-editor-title");
const widgetEditorClose = element("widget-editor-close");
const widgetSettings = element("widget-settings");
const tickerSettingsPanel = element("ticker-settings");
const widgetText = element("widget-text");
const widgetTextControl = element("widget-text-control");
const widgetX = element("widget-x");
const widgetY = element("widget-y");
const widgetSize = element("widget-size");
const widgetWidth = element("widget-width");
const widgetHeight = element("widget-height");
const timerControl = element("widget-timer-control");
const timerSeconds = element("widget-timer-seconds");
const timerToggle = element("widget-timer-toggle");
const timerReset = element("widget-timer-reset");
const timerStatus = element("widget-timer-status");
const wheelControl = element("widget-wheel-control");
const wheelEntries = element("widget-wheel-options");
const wheelSpin = element("widget-wheel-spin");
const wheelStatus = element("widget-wheel-status");
const counterControl = element("widget-counter-control");
const counterLabel = element("widget-counter-label");
const counterValue = element("widget-counter-value");
const televisionControl = element("widget-television-control");
const televisionSource = element("widget-television-source");
const televisionShare = element("widget-television-share");
const televisionChoose = element("widget-television-choose");
const televisionStop = element("widget-television-stop");
const televisionStatus = element("widget-television-status");

let detector;
let handDetector;
let handLoading;
let vision;
let mainTrackerLoading;
let trackingWorker;
let workerFailed = false;
let workerBusy = false;
let workerHandsReady = false;
let cameraSession = 0;
let nextTrackingTime = 0;
let cameraStream;
let lastVideoTime = -1;
let nextHandTime = 0;
let hands = [];
const face = { ...neutral };
let centeredPose;
let currentPose;
let filterCameraBlink = createBlinkFilter();
let lastFaceTime = -Infinity;
let consecutiveFaceFrames = 0;
let holdingPose = false;
let reacquiredAt = -Infinity;
let lastAnimationTime;
let nextRenderAt = 0;
let target = neutral;
let mic;
let captureWindow;
let captureContext;
let captureTimer;
let nextPreviewAt = 0;
let actionsWindow;
let actionsPinned = false;
let liveControls;
let refreshFavorites;
let reaction;
let baseReaction = "";
const launcherPinsControls = new URLSearchParams(location.search).get("pin-controls") === "1";
const browserControlsTitle = document.querySelector('meta[name="avatar-browser-controls-title"]')?.content;
const desktopPinsControls = launcherPinsControls || Boolean(browserControlsTitle);

function setPopupIcon(popupDocument, path) {
  const existing = popupDocument.head.querySelector('link[rel="icon"]');
  const icon = existing ?? popupDocument.createElement('link');
  icon.rel = 'icon';
  icon.type = 'image/x-icon';
  icon.href = new URL(path, window.location.href).href;
  if (!existing) popupDocument.head.append(icon);
}
const reactionDurations = new Map([
  ["zoom", 1900], ["celebrate", 3200], ["angry", 2600],
  ["crash", 2800], ["burst", 2700], ["popcorn", 4200], ["gaming", 5500],
  ["damn", 3400], ["laptop", 6500],
  ["wave", 3600], ["nod", 2000], ["shake", 2000]
]);
let background;
const backgroundPlaylists = new Map(Array.from(character.options, ({ value }) =>
  [value, { items: [], selectedId: "", seconds: 10, playing: false }]));
let activePlaylist;
let backgroundTransition;
let nextBackgroundAt = Infinity;
let backgroundDatabase;
let savedBackgroundIds = new Set();
let backgroundSave = Promise.resolve();
let ticker;
let sceneLayout;
let plazaAnchors = {}, anchorSignature = "", nextAnchorCheck = 0;
function syncPlazaAnchors(now) {
  if (now < nextAnchorCheck || !broadcastPublisher.active()) return;
  nextAnchorCheck = now + 120;
  const { width, height, regions } = sceneLayout;
  const points = {};
  for (const region of regions) {
    const { name, left, top, seat } = region;
    if (seat) points.sofa = { x: seat.x / width, y: seat.y / height };
    if (name === "television" || name === "retroTV") {
      points.tv = { x: (left + region.width * .5) / width, y: (top + region.height * .13) / height };
    } else if (["cat", "cat2", "cheems"].includes(name)) {
      const side = left + region.width / 2 < width / 2 ? 1 : 0;
      points[name] = { x: (left + region.width * side) / width, y: (top + region.height * .92) / height };
    }
  }
  const signature = JSON.stringify(points);
  if (signature === anchorSignature) return;
  anchorSignature = signature;
  plazaAnchors = points;
  broadcastPublisher.refresh?.();
}
let outlinedWidget;
let selectedLayer = "";
let selectedWidgets = [];
const groupOutlines = new Map();
let shownLayers = "";
let shownSelection = "";
let editingWidget = "text";
const widgetHistory = [];
let undoEditGroup;
let lastTickerSettings;
let captureAspect;
const wantsHands = () => !isBunuelo(character.value) && trackHands.checked;

try {
  trackHands.checked = localStorage.getItem("avatar-studio-track-hands") !== "off";
  liveMode.checked = localStorage.getItem("avatar-studio-live-mode") !== "off";
  const savedQuality = localStorage.getItem("avatar-studio-capture-quality");
  if (Object.hasOwn(captureProfiles, savedQuality)) captureQuality.value = savedQuality;
  const savedCharacter = localStorage.getItem("avatar-studio-character");
  if (Array.from(character.options).some(({ value }) => value === savedCharacter)) {
    character.value = savedCharacter;
  }
  const pinned = localStorage.getItem("avatar-studio-pinned-scene");
  if (backgroundPlaylists.has(pinned)) {
    sceneOwner = pinned;
    keepScene.checked = true;
  }
} catch {
  // The settings still work for the current session when storage is unavailable.
}

sceneOwner ??= character.value;
function showSceneOwner() {
  element("scene-owner").textContent = keepScene.checked
    ? "Editing scene · " + Array.from(character.options).find(option => option.value === sceneOwner).text
    : "";
}
showSceneOwner();

function updateCaptureLayout() {
  const portrait = captureFormat.value === "portrait";
  const width = portrait ? 405 : 1280;
  if (canvas.width !== width) canvas.width = width;
  canvas.parentElement.classList.toggle("portrait", portrait);
  captureAspect?.();
}

updateCaptureLayout();
captureFormat.addEventListener("change", updateCaptureLayout);
liveMode.addEventListener("change", () => {
  nextRenderAt = nextTrackingTime = nextHandTime = 0;
  try {
    localStorage.setItem("avatar-studio-live-mode", liveMode.checked ? "on" : "off");
  } catch {
    // Keep the current session's choice when storage is unavailable.
  }
});
captureQuality.addEventListener("change", () => {
  captureAspect?.();
  nextRenderAt = 0;
  try {
    localStorage.setItem("avatar-studio-capture-quality", captureQuality.value);
  } catch {
    // The selected quality still applies for this session.
  }
});
function baseName() {
  return character.value === "bunuelo-celestial" ? forms[0] : character.selectedOptions[0].text;
}
function syncCharacterControls() {
  const base = baseName();
  powerMode.options[1].text = "Manual · " + base;
  if (!celestial.power.form) element("active-form").textContent = base;
  const form = character.value === "bunuelo-celestial" ? celestial.appearance : 0;
  pieceEffects.clear();
  setAccessories(selectAccessories(character.value, form ? forms[form] : character.selectedOptions[0].text, form));
  trackHands.disabled = isBunuelo(character.value);
  element("celestial-controls").hidden = character.value !== "bunuelo-celestial";
}
syncCharacterControls();
function syncSceneOwner() {
  if (!keepScene.checked && sceneOwner !== character.value) {
    sceneOwner = character.value;
    activateBackgroundPlaylist();
  }
  showSceneOwner();
  syncAvatarSize();
  undoEditGroup = undefined;
  selectedLayer = outlinedWidget = "";
  setWidgetSelection([]);
  syncWidgetControls();
  syncWidgetCards();
}
keepScene.onchange = () => {
  syncSceneOwner();
  try {
    if (keepScene.checked) localStorage.setItem("avatar-studio-pinned-scene", sceneOwner);
    else localStorage.removeItem("avatar-studio-pinned-scene");
  } catch {}
  broadcastPublisher.refresh?.();
};
character.addEventListener("change", () => {
  syncSceneOwner();
  syncCharacterControls();
  hands = [];
  handStatus();
  if (cameraStream) enableHandTracking(cameraStream);
  broadcastPublisher.refresh?.();
  try {
    localStorage.setItem("avatar-studio-character", character.value);
  } catch {
    // Use the selection for this session when storage is unavailable.
  }
});

function status(message) {
  if (tracking.dataset.message === message) return;
  tracking.dataset.message = message;
  tracking.textContent = message;
}

function handStatus(message = "") {
  handsStatus.hidden = !message;
  if (handsStatus.dataset.message === message) return;
  handsStatus.dataset.message = message;
  handsStatus.textContent = message;
}

function showMicStatus(message = "") {
  micStatus.hidden = !message;
  micStatus.textContent = message;
}

function stopMic(message) {
  if (!mic) return;
  const { stream, audio } = mic;
  mic = undefined;
  for (const track of stream.getTracks()) track.stop();
  audio.close().catch(console.error);
  micButton.setAttribute("aria-pressed", "false");
  showMicStatus(message);
}

function resumeMic() {
  if (mic && mic.audio.state !== "running") mic.audio.resume().catch(console.error);
}

async function startMic() {
  if (mic || micButton.disabled) return;
  micButton.disabled = true;
  showMicStatus("Waiting for microphone permission…");
  let audio;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false
    });
    audio = new AudioContext();
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 600;
    filter.Q.value = .45;
    const analyser = audio.createAnalyser();
    analyser.fftSize = 1024;
    audio.createMediaStreamSource(stream).connect(filter).connect(analyser);
    stream.getAudioTracks()[0].addEventListener("ended", () => {
      if (mic?.stream === stream) stopMic("Microphone disconnected. Turn on Mic lip sync to retry.");
    }, { once: true });
    mic = { stream, audio, analyser, samples: new Float32Array(analyser.fftSize) };
    const updateStatus = () => {
      if (mic?.audio !== audio) return;
      showMicStatus(audio.state === "running"
        ? "Voice is driving the avatar’s mouth."
        : "Click in the studio to start lip sync.");
    };
    audio.addEventListener("statechange", updateStatus);
    micButton.setAttribute("aria-pressed", "true");
    updateStatus();
    resumeMic();
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop());
    if (audio) audio.close().catch(console.error);
    showMicStatus(error.name === "NotAllowedError"
      ? "Microphone access was blocked. Allow it in your browser and try again."
      : "Could not start the microphone. Check that it is connected and try again.");
  } finally {
    micButton.disabled = false;
  }
}

micButton.addEventListener("click", () => {
  if (!mic) startMic();
  else if (mic.audio.state === "running") stopMic();
  else resumeMic();
});
document.addEventListener("click", (event) => {
  if (event.target !== micButton) resumeMic();
});

function stopCamera() {
  cameraSession += 1;
  cameraStream?.getTracks().forEach((track) => track.stop());
  cameraStream = undefined;
  webcam.srcObject = null;
  lastVideoTime = -1;
  nextTrackingTime = 0;
  nextHandTime = 0;
  hands = [];
  handStatus();
  lastFaceTime = -Infinity;
  consecutiveFaceFrames = 0;
  holdingPose = false;
  reacquiredAt = -Infinity;
  centeredPose = undefined;
  currentPose = undefined;
  filterCameraBlink = createBlinkFilter();
  target = neutral;
  setCenterAvailable(false);
  cameraButton.textContent = "Enable camera";
}

function cameraStartMessage(error) {
  switch (error.name) {
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "Your camera may be in use by another app or tab. Release it there, then click Enable camera again.";
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return "Camera access was blocked. Allow it in the browser and Windows camera settings, then try again.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No camera was found. Check that it is connected and enabled, then try again.";
    default:
      return `Could not start the camera. ${error.message}`;
  }
}

async function enableHandTracking(stream) {
  if (!wantsHands()) return;
  if (trackingWorker) {
    if (workerHandsReady) {
      handStatus("Raise a hand near your face or shoulders to show a glove.");
    } else {
      handStatus("Loading hand tracking…");
      trackingWorker.postMessage({ type: "hands", modelUrl: handsModelUrl });
    }
    return;
  }
  if (!vision) return;
  if (handDetector) {
    handStatus("Raise a hand near your face or shoulders to show a glove.");
    return;
  }
  handStatus("Loading hand tracking…");
  try {
    const { HandLandmarker, fileset } = vision;
    handLoading ??= HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: handsModelUrl },
      runningMode: "VIDEO",
      numHands: 2
    }).finally(() => { handLoading = undefined; });
    handDetector ??= await handLoading;
    if (wantsHands() && stream === cameraStream) {
      handStatus("Raise a hand near your face or shoulders to show a glove.");
    }
  } catch (error) {
    console.error(error);
    if (wantsHands() && stream === cameraStream) {
      handStatus("Hand tracking could not load. Re-enable the camera to retry.");
    }
  }
}

trackHands.addEventListener("change", () => {
  try {
    localStorage.setItem("avatar-studio-track-hands", trackHands.checked ? "on" : "off");
  } catch {
    // Keep the live checkbox usable if the browser cannot save the preference.
  }
  hands = [];
  handStatus();
  if (trackHands.checked && cameraStream && !cameraButton.disabled) enableHandTracking(cameraStream);
});

function initializeMainTracker() {
  mainTrackerLoading ??= (async () => {
    const { FaceLandmarker, HandLandmarker, FilesetResolver } = await import(`${visionUrl}/vision_bundle.mjs`);
    const fileset = await FilesetResolver.forVisionTasks(`${visionUrl}/wasm`);
    vision = { HandLandmarker, fileset };
    detector = await FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: modelUrl },
      runningMode: "VIDEO",
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true
    });
  })().catch((error) => {
    mainTrackerLoading = undefined;
    throw error;
  });
  return mainTrackerLoading;
}

async function recoverTracking(worker, error) {
  if (trackingWorker !== worker) return;
  console.warn("Using the compatibility tracker.", error);
  worker.terminate();
  trackingWorker = undefined;
  workerFailed = true;
  workerBusy = workerHandsReady = false;
  const stream = cameraStream;
  if (!stream) return;
  status("Loading compatibility tracker…");
  try {
    await initializeMainTracker();
    if (stream === cameraStream) enableHandTracking(stream);
  } catch {
    if (stream !== cameraStream) return;
    stopCamera();
    status("Face tracking stopped. Enable the camera to retry.");
  }
}

async function initializeTracking() {
  if (trackingWorker || detector) return;
  if (!workerFailed && typeof Worker === "function" && typeof createImageBitmap === "function") {
    let worker;
    try {
      worker = new Worker("./tracking-worker.js");
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Tracking worker startup timed out.")), 15000);
        const finish = (callback, value) => {
          clearTimeout(timeout);
          callback(value);
        };
        worker.onerror = (event) => finish(reject, event.message);
        worker.onmessage = ({ data }) => finish(data.type === "ready" ? resolve : reject, data.message);
        worker.postMessage({ type: "init", visionUrl, modelUrl });
      });
      trackingWorker = worker;
      worker.onerror = (event) => recoverTracking(worker, event.message);
      worker.onmessage = ({ data }) => {
        if (trackingWorker !== worker) return;
        if (data.type === "failed") {
          recoverTracking(worker, data.message);
        } else if (data.type === "hands-ready") {
          workerHandsReady = true;
          if (cameraStream && wantsHands()) handStatus("Raise a hand near your face or shoulders to show a glove.");
        } else if (data.type === "hands-error") {
          console.warn(data.message);
          if (cameraStream && wantsHands()) handStatus("Hand tracking could not load. Re-enable the camera to retry.");
        } else if (data.type === "frame") {
          workerBusy = false;
          if (data.handError) workerHandsReady = false;
          if (!cameraStream || data.session !== cameraSession) return;
          applyFaceTracking(data.measured, data.now);
          if (wantsHands() && data.handLandmarks) applyHandTracking(data.handLandmarks, data.aspect);
          if (wantsHands() && data.handError) handleHandError(data.handError);
        }
      };
      return;
    } catch (error) {
      worker?.terminate();
      workerFailed = true;
      console.warn("Background tracking is unavailable. Using the compatibility tracker.", error);
    }
  }
  await initializeMainTracker();
}

async function startCamera() {
  if (cameraStream || cameraButton.disabled) return;
  demo.setAttribute("aria-pressed", "false");
  target = neutral;
  cameraButton.disabled = true;
  cameraButton.textContent = "Starting camera…";
  let loadingTracker = false;
  try {
    status("Waiting for camera permission…");
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
      audio: false
    });
    status("Loading face tracker…");
    loadingTracker = true;
    await initializeTracking();
    loadingTracker = false;
    cameraStream.getVideoTracks()[0].addEventListener("ended", () => {
      stopCamera();
      status("Camera disconnected");
    }, { once: true });
    webcam.srcObject = cameraStream;
    await webcam.play();
    cameraButton.textContent = "Disable camera";
    status("Looking for a face…");
    enableHandTracking(cameraStream);
  } catch (error) {
    stopCamera();
    console.error(error);
    status(loadingTracker
      ? `Could not load the face tracker. ${error.message}`
      : cameraStartMessage(error));
  } finally {
    cameraButton.disabled = false;
  }
}

cameraButton.addEventListener("click", () => {
  if (cameraStream) {
    stopCamera();
    status("Camera off");
  } else {
    startCamera();
  }
});

demo.addEventListener("click", () => {
  if (cameraButton.disabled) return;
  stopCamera();
  const enabled = demo.getAttribute("aria-pressed") !== "true";
  demo.setAttribute("aria-pressed", String(enabled));
  status(enabled ? "Demo motion playing" : "Camera off");
});

function setCenterAvailable(available) {
  if (centerButton.disabled === !available) return;
  centerButton.disabled = !available;
  if (liveControls) liveControls.center.disabled = !available;
  broadcastPublisher.refresh?.();
}

function centerFace() {
  if (!currentPose) return;
  centeredPose = currentPose;
  target = { ...poseForAvatar(currentPose, centeredPose), blink: target.blink };
  if (liveControls && !reaction) liveControls.status.textContent = "Face centered";
}
centerButton.addEventListener("click", centerFace);

function updateReactionControls() {
  broadcastPublisher.refresh?.();
  refreshFavorites?.(reaction);
  if (!liveControls) return;
  for (const button of liveControls.effects) {
    button.classList.toggle("is-playing", button.dataset.reaction === reaction?.kind);
  }
  liveControls.stop.disabled = !reaction || reaction.atBase;
  liveControls.status.textContent = reaction
    ? `Playing ${reaction.label.toLowerCase()}${reaction.continuous ? " (continuous)" : ""}`
    : "Ready";
}

function playReaction(kind, continuous, atBase = false) {
  if (!reactionDurations.has(kind)) return;
  const label = element("live-controls-template").content.querySelector(`[data-reaction="${kind}"]`).textContent;
  reaction = { kind, label, startedAt: performance.now(), duration: reactionDurations.get(kind), continuous, atBase };
  updateReactionControls();
}

function stopReaction() {
  if (baseReaction) return playReaction(baseReaction, true, true);
  reaction = undefined;
  updateReactionControls();
}

function bindReactionButtons(panelDocument, effects) {
  const template = panelDocument.querySelector(".live-modes-template");
  let openModes;
  for (const button of effects) {
    const kind = button.dataset.reaction;
    const label = button.textContent;
    const card = panelDocument.createElement("div");
    card.className = "live-effect";
    button.before(card);
    card.append(button, template.content.cloneNode(true));
    const choices = Array.from(card.querySelectorAll("[data-mode]"));
    for (const choice of choices) {
      const mode = choice.dataset.mode;
      choice.id = `reaction-${kind}-${mode}`;
      choice.title = mode === "continuous" ? "Continuous" : "Temporary";
      choice.setAttribute("aria-label", `${label}: ${choice.title}`);
    }
    button.setAttribute("aria-controls", choices.map((choice) => choice.id).join(" "));
    button.setAttribute("aria-expanded", "false");

    const close = (restoreFocus = false) => {
      if (openModes?.card !== card) return;
      openModes = undefined;
      button.setAttribute("aria-expanded", "false");
      if (restoreFocus) button.focus();
      for (const choice of choices) choice.hidden = true;
    };
    const open = () => {
      if (openModes?.card === card) return;
      openModes?.close(openModes.card.contains(panelDocument.activeElement));
      openModes = { card, close };
      for (const choice of choices) choice.hidden = false;
      button.setAttribute("aria-expanded", "true");
    };
    card.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse") open();
    });
    card.addEventListener("pointerleave", () => {
      if (!choices.includes(panelDocument.activeElement)) close();
    });
    card.addEventListener("focusout", (event) => {
      if (!card.contains(event.relatedTarget)) close();
    });
    card.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && openModes?.card === card) {
        event.preventDefault();
        close(true);
      }
    });
    button.addEventListener("click", () => {
      open();
      choices[0].focus();
    });
    for (const choice of choices) {
      choice.addEventListener("click", () => {
        playReaction(kind, choice.dataset.mode === "continuous");
        close(true);
      });
    }
  }
  panelDocument.addEventListener("pointerdown", (event) => {
    if (openModes && !openModes.card.contains(event.target)) openModes.close();
  });
}

async function openLiveControls(fromClick = false) {
  const existingWindow = actionsWindow && !actionsWindow.closed ? actionsWindow : undefined;
  const canUsePictureInPicture = fromClick && !desktopPinsControls && Boolean(window.documentPictureInPicture);
  if (existingWindow && (actionsPinned || !canUsePictureInPicture)) {
    if (fromClick) existingWindow.focus();
    return;
  }
  const width = 336;
  const height = 520;
  actionsWindowButton.disabled = true;
  try {
    let floatingWindow;
    if (canUsePictureInPicture) {
      try {
        floatingWindow = await window.documentPictureInPicture.requestWindow({ width, height });
      } catch {
        if (existingWindow) {
          existingWindow.focus();
          return;
        }
      }
    }
    const pictureInPicture = Boolean(floatingWindow);
    const pinned = pictureInPicture || desktopPinsControls;
    floatingWindow ??= window.open("about:blank", "avatar-studio-actions", `popup,width=${width},height=${height}`);
    if (!floatingWindow) {
      actionsWindowStatus.hidden = false;
      actionsWindowStatus.textContent = fromClick
        ? "Allow popups for Avatar Studio and try again."
        : "The browser blocked the startup panel. Click Open live controls to open it.";
      return;
    }
    actionsWindow = floatingWindow;
    actionsPinned = pinned;
    if (existingWindow && existingWindow !== floatingWindow) existingWindow.close();
    actionsWindowStatus.hidden = pinned;
    if (!pinned && window.documentPictureInPicture) {
      actionsWindowButton.textContent = "Pin live controls";
      actionsWindowStatus.textContent = "Click Pin live controls to keep the panel above OBS.";
    } else if (!pinned) {
      actionsWindowStatus.textContent = "Live controls opened in a regular window. Use a browser with Document Picture-in-Picture to keep them above OBS.";
    } else {
      actionsWindowButton.textContent = "Open live controls";
    }

    const panelDocument = floatingWindow.document;
    panelDocument.title = launcherPinsControls ? "Avatar Live Controls | Avatar Studio" : browserControlsTitle ?? "Avatar Live Controls";
    setPopupIcon(panelDocument, "/controls.ico");
    panelDocument.documentElement.lang = document.documentElement.lang;
    const stylesheet = panelDocument.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = document.querySelector('link[rel="stylesheet"]').href;
    panelDocument.head.append(stylesheet);
    panelDocument.body.replaceChildren(element("live-controls-template").content.cloneNode(true));
    if (!pictureInPicture) {
      floatingWindow.requestAnimationFrame(() => {
        const frameWidth = Math.max(0, floatingWindow.outerWidth - floatingWindow.innerWidth);
        const frameHeight = Math.max(0, floatingWindow.outerHeight - floatingWindow.innerHeight);
        floatingWindow.resizeTo(width + frameWidth, height + frameHeight);
      });
    }

    const center = panelDocument.querySelector(".live-center");
    const stop = panelDocument.querySelector(".live-stop");
    const effects = panelDocument.querySelectorAll("[data-reaction]");
    liveControls = { center, stop, effects, status: panelDocument.querySelector(".live-status") };
    liveControls.cats = panelDocument.querySelectorAll("[data-cat]");
    for (const button of liveControls.cats) {
      const name = button.dataset.cat;
      button.onclick = () => setWidgetVisible(name, !selectedWidget(name).enabled);
    }
    syncCats();
    center.disabled = centerButton.disabled;
    center.addEventListener("click", centerFace);
    stop.addEventListener("click", stopReaction);
    bindReactionButtons(panelDocument, effects);
    translatePanel(panelDocument);
    updateReactionControls();

    floatingWindow.addEventListener("pagehide", () => {
      if (actionsWindow !== floatingWindow) return;
      actionsWindow = undefined;
      actionsPinned = false;
      liveControls = undefined;
      actionsWindowButton.textContent = "Open live controls";
      actionsWindowStatus.hidden = true;
    }, { once: true });
    function tick() {
      if (floatingWindow.closed) return;
      if (!captureContext && document.hidden) renderIfDue();
      floatingWindow.requestAnimationFrame(tick);
    }
    floatingWindow.requestAnimationFrame(tick);
  } finally {
    actionsWindowButton.disabled = false;
  }
}
actionsWindowButton.addEventListener("click", () => openLiveControls(true));

function applyFaceTracking(measured, now) {
  consecutiveFaceFrames = measured ? consecutiveFaceFrames + 1 : 0;
  if (measured && consecutiveFaceFrames >= faceConfirmationFrames) {
    if (holdingPose) reacquiredAt = now;
    currentPose = measured;
    centeredPose ??= currentPose;
    lastFaceTime = now;
    holdingPose = false;
    target = poseForAvatar(currentPose, centeredPose);
    target.blink = filterCameraBlink(target.blink, now);
    setCenterAvailable(true);
    status("Face tracking active");
  } else if (currentPose && now - lastFaceTime > faceHoldDelay) {
    const { x, y, scale, roll, yaw, pitch, gaze } = face;
    target = { ...neutral, x, y, scale, roll, yaw, pitch, gaze };
    filterCameraBlink(0, now);
    currentPose = undefined;
    holdingPose = true;
    setCenterAvailable(false);
    status("Face out of view. Holding the last pose.");
  }
}

function applyHandTracking(result, aspect) {
  const reference = currentPose ?? centeredPose;
  hands = reference ? measureHands(result, reference, aspect, hands) : [];
  handStatus(hands.length
    ? "Hand tracking active"
    : "Raise a hand near your face or shoulders to show a glove.");
}

function handleHandError(error) {
  console.error(error);
  hands = [];
  handStatus("Hand tracking stopped. Re-enable the camera to retry.");
}

// Keep fractional frame intervals (20 samples/s at 30 fps), skipping missed
// deadlines after a stall instead of queuing work on the tracking worker.
function nextSample(previous, now, interval) {
  return previous && now - previous < interval ? previous + interval : now + interval;
}

function sampleTracking(now) {
  if ((!trackingWorker && !detector) || workerBusy || now + 2 < nextTrackingTime ||
      webcam.readyState < 2 || webcam.currentTime === lastVideoTime) return;
  lastVideoTime = webcam.currentTime;
  nextTrackingTime = liveMode.checked ? nextSample(nextTrackingTime, now, 50) : now + 30;
  const sampleHands = wantsHands() && (workerHandsReady || handDetector) && now + 2 >= nextHandTime;
  if (sampleHands) nextHandTime = liveMode.checked ? nextSample(nextHandTime, now, 100) : now + 65;

  if (trackingWorker) {
    const worker = trackingWorker;
    const session = cameraSession;
    workerBusy = true;
    createImageBitmap(webcam).then((frame) => {
      if (trackingWorker !== worker || session !== cameraSession) {
        frame.close();
        if (trackingWorker === worker) workerBusy = false;
        return;
      }
      try {
        worker.postMessage({ type: "frame", frame, now, session, trackHands: Boolean(sampleHands) }, [frame]);
      } catch (error) {
        frame.close();
        throw error;
      }
    }).catch((error) => {
      if (trackingWorker !== worker) return;
      workerBusy = false;
      if (session === cameraSession) recoverTracking(worker, error);
    });
    return;
  }

  const aspect = webcam.videoWidth / webcam.videoHeight;
  try {
    applyFaceTracking(measureFace(detector.detectForVideo(webcam, now), aspect), now);
  } catch (error) {
    console.error(error);
    stopCamera();
    status("Face tracking stopped. Enable the camera to retry.");
    return;
  }
  if (sampleHands) {
    try {
      applyHandTracking(handDetector.detectForVideo(webcam, now), aspect);
    } catch (error) {
      handDetector.close();
      handDetector = undefined;
      handleHandError(error);
    }
  }
}

function renderFrame(now) {
  if (cameraStream) {
    sampleTracking(now);
  } else if (demo.getAttribute("aria-pressed") === "true") {
    const t = now / 1000;
    const blink = t % 3.1 < .16 ? 1 : 0;
    const furrow = Math.max(0, Math.cos(t * .83));
    target = {
      ...neutral,
      roll: .08 * Math.sin(t * 1.7), x: 9 * Math.sin(t * 1.2), y: 7 * Math.cos(t * 2),
      yaw: .74 * Math.sin(t * 1.34), pitch: .19 * Math.cos(t * 2.1),
      gaze: 12 * Math.sin(t * 1.2), jaw: .1 + .7 * Math.abs(Math.sin(t * 7)),
      blink, smile: (.42 + .4 * Math.sin(t * 1.25)) * (1 - furrow),
      round: .5 + .45 * Math.cos(t * 4), leftBrow: .65 * Math.sin(t * 2.6), rightBrow: .5 * Math.sin(t * 2.6),
      leftFurrow: furrow, rightFurrow: furrow * .97, frown: furrow * .84, press: furrow * .57,
      leftSquint: furrow * .47, rightSquint: furrow * .47
    };
  }
  const reacquisition = Math.max(0, 1 - (now - reacquiredAt) / 420);
  let expression = target;
  if (mic?.audio.state === "running") {
    mic.analyser.getFloatTimeDomainData(mic.samples);
    const visualJaw = currentPose ? target.jaw : 0;
    expression = { ...target, jaw: Math.max(visualJaw, voiceJaw(mic.samples)) };
  }
  smoothFace(face, expression, Math.min(100, now - (lastAnimationTime ?? now)), 72 + 115 * reacquisition);
  lastAnimationTime = now;
  drawPreviewAndCapture(now);
}

function renderInterval() {
  if (captureContext && !captureWindow.closed) return captureProfiles[captureQuality.value].interval;
  return liveMode.checked ? previewInterval : fullRateInterval;
}

function renderIfDue() {
  const now = performance.now();
  if (now + 2 < nextRenderAt) return;
  const frameInterval = renderInterval();
  nextRenderAt = Math.max(nextRenderAt + frameInterval, now + frameInterval - 2);
  renderFrame(now);
}

function animate() {
  if (!captureContext || captureWindow.closed) renderIfDue();
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

let broadcastCanvas;
let nextBroadcastAt = 0;
const broadcastLinkStatus = element("broadcast-link-status");
const broadcastLinkMessages = {
  checking: "Checking the local Broadcast link…",
  ready: "Local preview. In Broadcast, add or reconnect Avatar Capture to use it as a source.",
  connecting: "Connecting Avatar Capture to Broadcast…",
  connected: "Avatar Capture is connected to Broadcast.",
  offline: "Local link unavailable. Reopen Avatar Studio and reconnect Avatar Capture in Broadcast.",
  unavailable: "Local preview. Open Avatar Studio from Broadcast to enable the direct link."
};
queueMicrotask(() => {
  extensionToggle.checked = true;
  extensionToggle.onchange();
});
const broadcastPublisher = publishAvatar(() => {
  broadcastCanvas ??= document.createElement("canvas");
  nextBroadcastAt = 0;
  drawPreviewAndCapture(performance.now());
  return broadcastCanvas;
}, {
  state: (withBackgrounds) => ({ center: !centerButton.disabled, kind: reaction?.kind ?? null,
    plazaAnchors,
    base: baseReaction, atBase: !!reaction?.atBase, character: character.value,
    transformation: {
      choices: sequences.map(s => (s.enabled ? "" : "Off · ") + s.name),
      index: sequences.indexOf(selected()), enabled: selected().enabled, none: noTransformation,
      forms: [baseName(), ...selected().phases.map(p => p.form)], form: progress.phase,
      manual: progress.manual, likes: progress.total, goal: nextGoal(), unit: selected().unit,
      source: source(selected()), transformed: !noTransformation && selected().enabled && !!progress.phase, winner: winner?.name
    },
    celestial: character.value === "bunuelo-celestial" ? {
      wings: celestial.wings, halo: celestial.halo, likes: celestial.power.likes, goal: nextGoal(),
      forms, form: celestial.power.form, manual: celestial.power.manual, tikfinity: celestial.tikfinity,
      extensionLikes: extensionToggle.checked ? (extensionExact ? "exact" : "waiting") : undefined,
      transformed: celestial.power.startedAt !== null
    } : undefined,
    keepScene: keepScene.checked, sceneOwner,
    cats: [selectedWidget("cat").enabled, selectedWidget("cat2").enabled],
    flips: graphicFlips(),
    backgrounds: withBackgrounds ? activePlaylist?.items.map(({id,name}) => [id,name.slice(0,72)]) ?? [] : undefined,
    background: activePlaylist?.selectedId ?? '',
    characters: Array.from(character.options, option => option.value),
    continuous: !!reaction?.continuous, kinds: [...reactionDurations.keys()] }),
  run(command) {
    if (pieceEffects.run(command)) return;
    const flip = /^flip:([a-zA-Z0-9]+):(flipX|flipY):([01])$/.exec(command);
    if (flip && graphics.includes(flip[1])) return updateWidgetData({ [flip[2]]: flip[3] === "1" }, flip[1]);
    const cat = /^cat:([12]):([01])$/.exec(command);
    if (cat) return setWidgetVisible(cat[1] === "1" ? "cat" : "cat2", cat[2] === "1");
    if (/^sequence:[0-9]+$/.test(command)) {
      const item = sequences[Number(command.slice(9))];
      if (item) {
        element("sequence").value = item.id;
        element("sequence").onchange();
      }
      return;
    }
    if (/^enabled:[01]$/.test(command)) {
      element("sequence-enabled").checked = command.endsWith("1");
      return element("sequence-enabled").onchange();
    }
    const power = /^power:(1|10|99|1000|transform|reset|auto|none|form:[0-9]+)$/.exec(command);
    if (power) return runPower(power[1]);
    const accessory = /^celestial:(wings|halo):([01])$/.exec(command);
    if (accessory && character.value === "bunuelo-celestial") {
      const toggle = element("celestial-" + accessory[1]);
      toggle.checked = accessory[2] === "1";
      toggle.dispatchEvent(new Event("change"));
      return;
    }
    if (command.startsWith("background:")) {
      const key = command.slice(11);
      if (key && !activePlaylist.items.some(item => item.id === key)) return;
      backgroundChoice.value = key;
      backgroundChoice.dispatchEvent(new Event("change"));
      return;
    }
    if (command === "center" && !centerButton.disabled) return centerFace();
    if (command === "stop") return stopReaction();
    if (command.startsWith("base:")) {
      const kind = command.slice(5);
      if (kind && !reactionDurations.has(kind)) return;
      baseReaction = kind;
      try { localStorage.setItem("avatar-studio-base", kind); } catch {}
      if (!reaction || reaction.atBase) stopReaction();
      else updateReactionControls();
      return;
    }
    if (command === "keep:1" || command === "keep:0") {
      keepScene.checked = command === "keep:1";
      keepScene.onchange();
      return;
    }
    if (command.startsWith("character:")) {
      const id = command.slice(10);
      if (character.value !== id && Array.from(character.options).some(option => option.value === id)) {
        character.value = id;
        character.dispatchEvent(new Event("change"));
        stopReaction();
      }
      return;
    }
    const match = /^(once|loop):([a-z]+)$/.exec(command);
    if (match) playReaction(match[2], match[1] === "loop");
  }
}, state => {
  broadcastLinkStatus.dataset.state = state;
  broadcastLinkStatus.textContent = broadcastLinkMessages[state];
});
setInterval(() => {
  if (!captureContext && document.hidden && broadcastPublisher.active()) renderIfDue();
}, previewInterval);

try {
  const savedBase = localStorage.getItem("avatar-studio-base");
  if (reactionDurations.has(savedBase)) baseReaction = savedBase;
} catch {}
if (baseReaction) stopReaction();
let captureBackdrop;
let musicLevel = 0;
let lastMusicFrame = 0;
function drawPreviewAndCapture(now) {
  if (captureWindow?.closed) {
    clearInterval(captureTimer);
    captureWindow = undefined;
    captureContext = undefined;
    captureBackdrop = undefined;
    captureAspect = undefined;
  }

  const output = captureContext ?? ctx;
  if (reaction && !reaction.continuous && now - reaction.startedAt >= reaction.duration) {
    stopReaction();
  }
  if (backgroundSlideshow.checked && now >= nextBackgroundAt) {
    const { items } = activePlaylist;
    const next = (items.indexOf(background) + 1) % items.length;
    selectBackground(items[next], now);
  }
  if (backgroundTransition?.startedAt === null) {
    if (backgroundVideoReady(background)) {
      backgroundTransition.startedAt = now;
      scheduleBackground(now);
    }
  }
  if (backgroundTransition?.startedAt != null && now - backgroundTransition.startedAt >= backgroundTransition.duration) {
    backgroundTransition = undefined;
  }
  const share = televisionShares.get(sceneOwner);
  const step = Math.max(0, now - lastMusicFrame) / 450;
  lastMusicFrame = now;
  musicLevel = broadcastPublisher.musicPlaying() ? Math.min(1, musicLevel + step) : Math.max(0, musicLevel - step);
  const renderOptions = {
    celestial,
    musicLevel,
    sceneOwner, transition: backgroundTransition, ticker, widgets: widgetsByCharacter[sceneOwner],
    televisionVideo: share?.track.readyState === "live" && !share.track.muted ? share.video : undefined
  };
  sceneLayout = renderAvatarWindow(output, face, hands, character.value, now, background, reaction, renderOptions);
  syncPlazaAnchors(now);
  captureBackdrop?.();
  // At 30 fps every rendered frame is due. A second clock can drop frames
  // when a late animation callback is followed by an on-time one.
  const highRate = renderInterval() < previewInterval;
  if (broadcastPublisher.active() && broadcastCanvas && (!highRate || now + 2 >= nextBroadcastAt)) {
    nextBroadcastAt = Math.max(nextBroadcastAt + previewInterval, now + previewInterval - 2);
    const scale = Math.min(1, 1280 / Math.max(output.canvas.width, output.canvas.height));
    const width = Math.max(2, Math.round(output.canvas.width * scale));
    const height = Math.max(2, Math.round(output.canvas.height * scale));
    if (broadcastCanvas.width !== width) broadcastCanvas.width = width;
    if (broadcastCanvas.height !== height) broadcastCanvas.height = height;
    broadcastCanvas.getContext("2d").drawImage(output.canvas, 0, 0, width, height);
  }
  if (document.hidden || (captureContext && highRate && now + 2 < nextPreviewAt)) return;
  nextPreviewAt = Math.max(nextPreviewAt + previewInterval, now + previewInterval - 2);
  canvas.classList.toggle("has-widgets", sceneLayout.regions.length > 0);
  if (selectedWidgets.some((name) => !sceneLayout.regions.some((region) => region.name === name))) {
    setWidgetSelection(selectedWidgets.filter((name) => sceneLayout.regions.some((region) => region.name === name)));
  }
  syncSceneLayers();
  drawWidgetSelection();
  syncWidgetActionStatus();
  // The capture and the WebRTC copy must both precede the local audition.
  if (previewLayers) {
    renderAvatarWindow(ctx, face, hands, character.value, now, background, reaction, {
      ...renderOptions, celestial: { ...celestial, layers: previewLayers }
    });
  } else if (captureContext) ctx.drawImage(output.canvas, 0, 0, canvas.width, canvas.height);
}

function openAvatarWindow() {
  if (captureWindow && !captureWindow.closed) {
    captureWindow.focus();
    return;
  }
  clearInterval(captureTimer);
  captureWindow = window.open("about:blank", "avatar-studio-capture",
    `popup,left=${screen.availLeft ?? 0},top=${screen.availTop ?? 0},width=${screen.availWidth},height=${screen.availHeight}`);
  if (!captureWindow) {
    captureStatus.textContent = "The browser blocked the capture window. Click Open avatar window to open it.";
    captureStatus.hidden = false;
    return;
  }
  captureStatus.hidden = true;

  const captureDocument = captureWindow.document;
  captureDocument.title = "Avatar Capture";
  setPopupIcon(captureDocument, "/capture.ico");
  captureDocument.documentElement.lang = document.documentElement.lang;
  Object.assign(captureDocument.body.style, {
    margin: "0", overflow: "hidden", background: "#111713", height: "100vh", display: "grid", placeItems: "center"
  });
  const output = captureDocument.createElement("canvas");
  const localizeCapture = () => {
    captureDocument.documentElement.lang = document.documentElement.lang;
    output.setAttribute("aria-label", t("capture.help"));
  };
  localizeCapture();
  document.addEventListener("languagechange", localizeCapture);
  captureWindow.addEventListener("pagehide", () => document.removeEventListener("languagechange", localizeCapture), { once: true });
  Object.assign(output.style, {
    display: "block", cursor: "none", touchAction: "none", position: "relative"
  });
  bindCaptureWidgets(output);
  output.addEventListener("dblclick", async (event) => {
    const hit = widgetAt(output, event, false);
    if (hit && hit.region.name !== "avatar") return;
    try {
      if (captureDocument.fullscreenElement) await captureDocument.exitFullscreen();
      else await captureDocument.documentElement.requestFullscreen();
    } catch (error) {
      console.error(error);
    }
  });
  // Fill unused fullscreen space without cropping the scene or changing Broadcast.
  const backdrop = captureDocument.createElement("canvas");
  backdrop.width = backdrop.height = 32;
  backdrop.setAttribute("aria-hidden", "true");
  Object.assign(backdrop.style, {
    position: "fixed", inset: "-10%", width: "120%", height: "120%",
    filter: "blur(5vmin) brightness(.55)", pointerEvents: "none"
  });
  captureDocument.body.style.cursor = "none";
  captureDocument.body.replaceChildren(output, backdrop);
  output.style.zIndex = "1";
  const fill = backdrop.getContext("2d", { alpha: false });
  const capture = captureWindow;
  let sideBars;
  captureBackdrop = () => {
    if (backdrop.hidden) return;
    // Extend only the outer pixels, avoiding a second silhouette in the margins.
    for (const side of [0, 1]) {
      if (sideBars) fill.drawImage(output, side * (output.width - 1), 0, 1, output.height, side * 16, 0, 16, 32);
      else fill.drawImage(output, 0, side * (output.height - 1), output.width, 1, 0, side * 16, 32, 16);
    }
  };
  function updateBackdrop() {
    const spareWidth = capture.innerWidth - capture.innerHeight * output.width / output.height;
    sideBars = spareWidth > 0;
    const full = captureDocument.fullscreenElement || capture.matchMedia("(display-mode: fullscreen)").matches ||
      (capture.innerHeight >= capture.screen.height - 1 && capture.innerWidth >= capture.screen.width - 1);
    backdrop.hidden = !full || Math.abs(spareWidth) < 1;
  }
  captureDocument.addEventListener("fullscreenchange", updateBackdrop);
  captureWindow.addEventListener("resize", updateBackdrop);
  captureContext = output.getContext("2d", { alpha: false });
  captureAspect = () => {
    if (capture.closed) return;
    const units = captureProfiles[captureQuality.value].units;
    const portrait = captureFormat.value === "portrait";
    const width = (portrait ? 9 : 16) * units;
    const height = (portrait ? 16 : 9) * units;
    output.style.width = `min(100vw, calc(100vh * ${width / height}))`;
    output.style.aspectRatio = `${width} / ${height}`;
    if (output.width !== width) output.width = width;
    if (output.height !== height) output.height = height;
    updateBackdrop();
  };
  captureAspect();
  drawPreviewAndCapture(performance.now());
  let lastCaptureFrame = performance.now();
  function tick() {
    if (capture.closed) return;
    lastCaptureFrame = performance.now();
    renderIfDue();
    capture.requestAnimationFrame(tick);
  }
  capture.requestAnimationFrame(tick);
  captureTimer = setInterval(() => {
    // An occluded capture window can stop delivering animation frames while OBS still uses it.
    if (capture.closed || performance.now() - lastCaptureFrame > 85) renderIfDue();
  }, fullRateInterval);
}

avatarWindowButton.addEventListener("click", openAvatarWindow);
window.addEventListener("pagehide", () => {
  captureWindow?.close();
  actionsWindow?.close();
  stopMic();
  if (televisionRequest) televisionRequest.cancelled = true;
  for (const avatar of televisionShares.keys()) stopTelevisionShare(avatar);
});

fullscreen.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    console.error(error);
  }
});
document.addEventListener("fullscreenchange", () => {
  fullscreen.setAttribute("aria-pressed", String(Boolean(document.fullscreenElement)));
  fullscreen.textContent = document.fullscreenElement ? "Exit full screen" : "Studio full screen";
});

function showBackgroundStatus(message) {
  backgroundStatus.hidden = !message;
  backgroundStatus.textContent = message;
}

function syncBackgroundControls() {
  const { items } = activePlaylist;
  const selectedIndex = items.indexOf(background);
  const zoom = Math.round((background?.zoom ?? 1) * 100);
  backgroundZoom.value = String(zoom);
  backgroundScale.value = `${zoom}%`;
  backgroundZoom.disabled = backgroundReset.disabled = backgroundRemove.disabled = !background;
  backgroundChoice.disabled = !items.length;
  backgroundChoice.value = background?.id ?? "";
  backgroundEarlier.disabled = selectedIndex < 1;
  backgroundLater.disabled = selectedIndex < 0 || selectedIndex >= items.length - 1;
  backgroundSlideshow.disabled = backgroundInterval.disabled = items.length < 2;
  backgroundSlideshow.checked = activePlaylist.playing && !backgroundSlideshow.disabled;
  backgroundInterval.value = String(activePlaylist.seconds);
  canvas.classList.toggle("has-background", Boolean(background));
  canvas.tabIndex = background ? 0 : -1;
}

function syncBackgroundChoices() {
  backgroundChoice.replaceChildren(new Option("Scene default", ""), ...activePlaylist.items.map(({ id, name }, index) =>
    new Option(`${index + 1}. ${name}`, id)));
}

function scheduleBackground(now = performance.now()) {
  nextBackgroundAt = backgroundSlideshow.checked ? now + activePlaylist.seconds * 1000 : Infinity;
}

function selectBackground(next, now = performance.now(), fade = true) {
  const previous = background;
  // If a clip is still loading, keep the last visible background as the source.
  const pending = backgroundTransition?.startedAt === null;
  const outgoing = pending ? backgroundTransition.from : previous;
  if (previous !== next && previous?.kind === "video") previous.media.pause();
  background = next;
  activePlaylist.selectedId = next?.id ?? "";
  backgroundTransition = fade && outgoing && next && outgoing !== next && (!backgroundTransition || pending)
    ? { from: outgoing, startedAt: next.kind === "video" ? null : now, duration: backgroundFadeDuration }
    : undefined;
  if (next?.kind === "video") {
    if (previous !== next) next.media.currentTime = 0;
    next.media.play().catch((error) => {
      if (error.name !== "AbortError" && background === next && next.media.paused) {
        showBackgroundStatus("B-roll could not play. Select the clip again to retry.");
      }
    });
  }
  syncBackgroundControls();
  scheduleBackground(now);
  broadcastPublisher.refresh?.();
}

function pauseBackgroundSlideshow() {
  activePlaylist.playing = false;
  backgroundSlideshow.checked = false;
  nextBackgroundAt = Infinity;
}

function activateBackgroundPlaylist() {
  activePlaylist = backgroundPlaylists.get(sceneOwner);
  showBackgroundStatus("");
  syncBackgroundChoices();
  selectBackground(activePlaylist.items.find(({ id }) => id === activePlaylist.selectedId), performance.now(), false);
}

function openBackgroundDatabase() {
  backgroundDatabase ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("avatar-studio", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("background");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return backgroundDatabase;
}

async function backgroundTransaction(mode, update) {
  const database = await openBackgroundDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("background", mode);
    const result = update(transaction.objectStore("background"));
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function decodeBackground(file, kind) {
  if (kind === "video") {
    const media = document.createElement("video");
    const url = URL.createObjectURL(file);
    media.muted = true;
    media.defaultMuted = true;
    media.loop = true;
    media.playsInline = true;
    media.preload = "auto";
    try {
      await new Promise((resolve, reject) => {
        const events = new AbortController();
        const done = (error) => {
          clearTimeout(timeout);
          events.abort();
          if (error) reject(error);
          else resolve();
        };
        const timeout = setTimeout(() => done(new Error("Video took too long to load")), 15000);
        media.addEventListener("loadeddata", () => {
          done(media.videoWidth && media.videoHeight ? undefined : new Error("Empty video"));
        }, { signal: events.signal });
        media.addEventListener("error", () => done(new Error("Unsupported video")), { signal: events.signal });
        media.src = url;
      });
      return { media, kind, url };
    } catch (error) {
      URL.revokeObjectURL(url);
      media.removeAttribute("src");
      media.load();
      throw error;
    }
  }
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("Empty image");
    return { media: image, kind: "image" };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function backgroundImageKey(id) {
  return id === "legacy" ? "image" : `image:${id}`;
}

function saveBackgrounds() {
  const files = Array.from(backgroundPlaylists.values()).flatMap(({ items }) =>
    items.map(({ id, file }) => [id, file]));
  const ids = new Set(files.map(([id]) => id));
  const playlists = Object.fromEntries(Array.from(backgroundPlaylists, ([avatar, playlist]) => [avatar, {
    ...playlist, items: playlist.items.map(({ id, name, kind, x, y, zoom }) => ({ id, name, kind, x, y, zoom }))
  }]));
  backgroundSave = backgroundSave.catch(() => {}).then(async () => {
    await backgroundTransaction("readwrite", (store) => {
      store.put(playlists, "playlists");
      for (const [id, file] of files) {
        if (!savedBackgroundIds.has(id)) store.put(file, backgroundImageKey(id));
      }
      for (const id of savedBackgroundIds) {
        if (ids.has(id)) continue;
        store.delete(backgroundImageKey(id));
        if (id === "legacy") store.delete("framing");
      }
    });
    savedBackgroundIds = ids;
  });
  return backgroundSave.catch(() => {
    showBackgroundStatus("Background changes could not be saved in this browser.");
  });
}

function normalizeBackgroundInterval(value) {
  return Math.min(120, Math.max(2, Math.round(Number(value) || 10)));
}

async function restoreBackground() {
  const initialCharacter = sceneOwner;
  try {
    const { playlists, playlist, file, framing } = await backgroundTransaction("readonly", (store) => ({
      playlists: store.get("playlists"),
      playlist: store.get("playlist"),
      file: store.get("image"),
      framing: store.get("framing")
    }));
    const oldPlaylist = playlist.result ?? {
      items: file.result ? [{ id: "legacy", name: file.result.name || "Saved image", ...framing.result }] : []
    };
    const saved = playlists.result ?? { [initialCharacter]: oldPlaylist };
    const ids = Array.from(backgroundPlaylists.keys()).flatMap((avatar) => saved[avatar]?.items.map(({ id }) => id) ?? []);
    savedBackgroundIds = new Set(ids);
    const files = await backgroundTransaction("readonly", (store) =>
      new Map(ids.map((id) => [id, store.get(backgroundImageKey(id))])));
    let unavailable = false;
    await Promise.all(Array.from(backgroundPlaylists, async ([avatar, target]) => {
      const stored = saved[avatar];
      if (!stored) return;
      const restored = await Promise.allSettled(stored.items.map(async (item) => {
        const file = files.get(item.id).result;
        return { x: 0, y: 0, zoom: 1, ...item, file, ...await decodeBackground(file, item.kind) };
      }));
      unavailable ||= restored.some(({ status }) => status === "rejected");
      const items = restored.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      const selected = items.find(({ id }) => id === stored.selectedId) ?? items[0];
      Object.assign(target, {
        items, selectedId: stored.selectedId === "" ? "" : selected?.id ?? "",
        playing: Boolean(stored.playing && items.length > 1), seconds: normalizeBackgroundInterval(stored.seconds)
      });
    }));
    activateBackgroundPlaylist();
    if (!playlists.result && oldPlaylist.items.length && !unavailable) await saveBackgrounds();
    if (unavailable) {
      showBackgroundStatus("Some saved backgrounds could not be opened.");
    }
  } catch {
    showBackgroundStatus("The saved backgrounds could not be opened.");
  } finally {
    backgroundFile.disabled = false;
  }
}

backgroundFile.addEventListener("change", async () => {
  const files = [...backgroundFile.files];
  if (!files.length) return;
  const playlist = activePlaylist;
  backgroundFile.disabled = true;
  showBackgroundStatus("Opening backgrounds…");
  try {
    const opened = await Promise.allSettled(files.map(async (file) => ({
      id: crypto.randomUUID(), name: file.name, file, x: 0, y: 0, zoom: 1,
      ...await decodeBackground(file, file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(file.name)
        ? "video" : "image")
    })));
    const added = opened.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
    const skipped = files.length - added.length;
    if (playlist === activePlaylist) {
      showBackgroundStatus(added.length
        ? `Added ${added.length} ${added.length === 1 ? "background" : "backgrounds"}.${skipped ? ` Could not open ${skipped}.` : ""}`
        : "These backgrounds could not be opened. Try PNG, JPG, WebP, MP4, or WebM.");
    }
    if (!added.length) return;
    playlist.playing = false;
    playlist.items.push(...added);
    playlist.selectedId = added[0].id;
    if (playlist === activePlaylist) {
      syncBackgroundChoices();
      selectBackground(added[0]);
    }
    await saveBackgrounds();
  } finally {
    backgroundFile.value = "";
    backgroundFile.disabled = false;
  }
});

backgroundChoice.addEventListener("change", () => {
  pauseBackgroundSlideshow();
  selectBackground(activePlaylist.items.find(({ id }) => id === backgroundChoice.value));
  saveBackgrounds();
});
backgroundSlideshow.addEventListener("change", () => {
  activePlaylist.playing = backgroundSlideshow.checked;
  scheduleBackground();
  saveBackgrounds();
});
backgroundInterval.addEventListener("change", () => {
  activePlaylist.seconds = normalizeBackgroundInterval(backgroundInterval.value);
  backgroundInterval.value = String(activePlaylist.seconds);
  scheduleBackground();
  saveBackgrounds();
});
backgroundZoom.addEventListener("input", () => {
  if (!background) return;
  pauseBackgroundSlideshow();
  backgroundTransition = undefined;
  background.zoom = Number(backgroundZoom.value) / 100;
  backgroundScale.value = `${backgroundZoom.value}%`;
});
backgroundZoom.addEventListener("change", saveBackgrounds);

backgroundReset.addEventListener("click", () => {
  if (!background) return;
  pauseBackgroundSlideshow();
  backgroundTransition = undefined;
  Object.assign(background, { x: 0, y: 0, zoom: 1 });
  syncBackgroundControls();
  saveBackgrounds();
});

backgroundRemove.addEventListener("click", () => {
  const { items } = activePlaylist;
  const index = items.indexOf(background);
  if (index < 0 || !confirm(t("background.delete", { name: background.name }))) return;
  pauseBackgroundSlideshow();
  const [removed] = items.splice(index, 1);
  syncBackgroundChoices();
  selectBackground(items[Math.min(index, items.length - 1)], performance.now(), !removed.url);
  if (removed.url) {
    URL.revokeObjectURL(removed.url);
    removed.media.removeAttribute("src");
    removed.media.load();
  }
  showBackgroundStatus("");
  saveBackgrounds();
});

function moveBackgroundInPlaylist(offset) {
  const { items } = activePlaylist;
  const index = items.indexOf(background);
  const target = index + offset;
  if (index < 0 || target < 0 || target >= items.length) return;
  pauseBackgroundSlideshow();
  [items[index], items[target]] = [items[target], items[index]];
  syncBackgroundChoices();
  syncBackgroundControls();
  saveBackgrounds();
}

backgroundEarlier.addEventListener("click", () => moveBackgroundInPlaylist(-1));
backgroundLater.addEventListener("click", () => moveBackgroundInPlaylist(1));

function moveBackground(surface, dx, dy) {
  const bounds = surface.getBoundingClientRect();
  if (!background || !bounds.width || !bounds.height) return;
  const overflow = backgroundOverflow(background, surface.width, surface.height);
  if (overflow.x > .5) {
    background.x = Math.max(-1, Math.min(1, background.x + dx * 2 * surface.width / (bounds.width * overflow.x)));
  }
  if (overflow.y > .5) {
    background.y = Math.max(-1, Math.min(1, background.y + dy * 2 * surface.height / (bounds.height * overflow.y)));
  }
}

function widgetAt(surface, event, editing = true) {
  if (!sceneLayout?.regions.length) return;
  const box = surface.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const scaleX = box.width / sceneLayout.width;
  const scaleY = box.height / sceneLayout.height;
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  for (let i = sceneLayout.regions.length - 1; i >= 0; i--) {
    const region = sceneLayout.regions[i];
    const resizable = editing;
    const reach = resizable ? (event.pointerType === "touch" ? 13 : 7) : 0;
    const left = x - region.left * scaleX;
    const top = y - region.top * scaleY;
    const right = region.width * scaleX - left;
    const bottom = region.height * scaleY - top;
    if (Math.min(left, top, right, bottom) < -reach) continue;
    const reachX = Math.min(reach, region.width * scaleX * .28);
    const reachY = Math.min(reach, region.height * scaleY * .28);
    const edgeX = resizable ? (left <= reachX ? -1 : right <= reachX ? 1 : 0) : 0;
    const edgeY = resizable ? (top <= reachY ? -1 : bottom <= reachY ? 1 : 0) : 0;
    return { region, edgeX, edgeY, scaleX, scaleY };
  }
}

function bindCaptureWidgets(surface) {
  const holdDelay = 300;
  const capture = surface.ownerDocument.defaultView;
  let press;
  function widgetHit(event) {
    const hit = widgetAt(surface, event, false);
    return hit && hit.region.name !== "avatar" ? hit : undefined;
  }
  function updatePress(point) {
    press.point = point;
    press.held ||= performance.now() - press.startedAt >= holdDelay;
    const distance = Math.hypot(point.clientX - press.x, point.clientY - press.y);
    press.travelled ||= distance > 8;
    if (press.held && (press.moving || press.travelled)) {
      press.moving = true;
      moveSceneSelection(press, point);
    }
  }
  function updateCursor(event) {
    if (press?.held) surface.style.cursor = press.moving ? "grabbing" : "grab";
    else {
      const hit = event && widgetHit(event);
      surface.style.cursor = hit ? (captureActions[hit.region.name] ? "pointer" : "grab") : "none";
    }
  }
  function finishPress(event, cancelled = false) {
    if (press?.id !== event.pointerId) return;
    if (!cancelled) updatePress(event);
    const { held, travelled, moving, name, avatar, holdTimer } = press;
    const tap = !cancelled && !held && !travelled && avatar === sceneOwner && name === widgetHit(event)?.region.name;
    capture.clearTimeout(holdTimer);
    if (moving) saveSceneDrag(press);
    press = undefined;
    if (tap) captureActions[name]?.();
    updateCursor(event);
  }
  surface.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const hit = widgetHit(event);
    if (!hit) return;
    press = startSceneDrag(hit, event);
    if (!press) return;
    press.startedAt = performance.now();
    press.point = event;
    press.holdTimer = capture.setTimeout(() => {
      if (!press) return;
      press.held = true;
      updatePress(press.point);
      updateCursor();
    }, holdDelay);
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener("pointermove", (event) => {
    if (press?.id === event.pointerId) updatePress(event);
    updateCursor(event);
  });
  surface.addEventListener("pointerup", (event) => finishPress(event));
  surface.addEventListener("pointercancel", (event) => finishPress(event, true));
  surface.addEventListener("lostpointercapture", (event) => finishPress(event, true));
  surface.addEventListener("pointerleave", () => { if (!press) updateCursor(); });
  surface.addEventListener("contextmenu", (event) => {
    if (press || widgetHit(event)) event.preventDefault();
  });
  capture.addEventListener("pagehide", () => {
    if (press) finishPress({ pointerId: press.id }, true);
  });
}

function drawWidgetSelection() {
  const multiple = selectedWidgets.length > 1;
  if (multiple) {
    for (const region of sceneLayout?.regions ?? []) {
      const outline = groupOutlines.get(region.name);
      if (outline) positionSceneBox(outline, region, sceneLayout.width, sceneLayout.height);
    }
  }
  const active = outlinedWidget || selectedLayer;
  const region = !multiple && active && sceneLayout?.regions.find(({ name }) => name === active);
  sceneSelection.hidden = !region;
  if (!region) return;
  sceneSelection.classList.toggle("avatar-selection", region.name === "avatar");
  positionSceneBox(sceneSelection, region, sceneLayout.width, sceneLayout.height);
}

function positionSceneBox(box, region, width = 1, height = 1) {
  Object.assign(box.style, {
    left: `${region.left / width * 100}%`, top: `${region.top / height * 100}%`,
    width: `${region.width / width * 100}%`, height: `${region.height / height * 100}%`
  });
}

function syncSceneLayers() {
  const layers = sceneLayout?.regions.map(({ name }) => name) ?? [];
  const key = layers.join(",");
  if (key === shownLayers && selectedLayer === shownSelection) return;
  if (shownLayers !== key) {
    shownLayers = key;
    layerChoice.replaceChildren(new Option("Select a layer", ""), ...layers.slice().reverse().map((name) =>
      new Option(name === "avatar" ? "Avatar" : widgetNames[name], name)));
  }
  const index = layers.indexOf(selectedLayer);
  if (index < 0) selectedLayer = "";
  shownSelection = selectedLayer;
  syncFlips();
  if (layerChoice.value !== selectedLayer) layerChoice.value = selectedLayer;
  for (const button of layerButtons) {
    const towardFront = button.dataset.layerMove === "front" || button.dataset.layerMove === "forward";
    button.disabled = index < 0 || (towardFront ? index === layers.length - 1 : index === 0);
  }
}

function setWidgetSelection(names, primary = names.at(-1) ?? "") {
  selectedWidgets = names;
  selectedLayer = primary;
  outlinedWidget = "";
  const outlined = names.length > 1 ? names : [];
  for (const [name, outline] of groupOutlines) {
    if (outlined.includes(name)) continue;
    outline.remove();
    groupOutlines.delete(name);
  }
  for (const name of outlined) {
    if (groupOutlines.has(name)) continue;
    const outline = document.createElement("div");
    outline.className = "scene-selection";
    sceneGroup.append(outline);
    groupOutlines.set(name, outline);
  }
  groupCount.hidden = outlined.length === 0;
  if (outlined.length) groupCount.value = `${outlined.length} widgets selected`;
  syncSceneLayers();
  drawWidgetSelection();
}

function selectSceneLayer(name) {
  setWidgetSelection([], name);
}

function marqueePoint(surface, event) {
  const box = surface.getBoundingClientRect();
  return {
    x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
    y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height))
  };
}

function updateMarquee(surface, drag, event) {
  if (!sceneLayout || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4 && sceneMarquee.hidden) return;
  const point = marqueePoint(surface, event);
  const left = Math.min(point.x, drag.origin.x);
  const top = Math.min(point.y, drag.origin.y);
  const width = Math.abs(point.x - drag.origin.x);
  const height = Math.abs(point.y - drag.origin.y);
  positionSceneBox(sceneMarquee, { left, top, width, height });
  sceneMarquee.hidden = false;
  const { width: sceneWidth, height: sceneHeight, regions } = sceneLayout;
  const names = regions.filter((region) =>
    region.name !== "avatar" &&
    region.left < (left + width) * sceneWidth && region.left + region.width > left * sceneWidth &&
    region.top < (top + height) * sceneHeight && region.top + region.height > top * sceneHeight
  ).map(({ name }) => name);
  if (names.length !== selectedWidgets.length || names.some((name, index) => name !== selectedWidgets[index])) {
    setWidgetSelection(names);
  }
}

function saveLayerOrder(avatar, order) {
  const settings = widgetsByCharacter[avatar] ??= {};
  settings.order = order;
  persistWidgets();
  drawPreviewAndCapture(performance.now());
}

function moveSceneLayer(direction) {
  const layers = sceneLayout?.regions.map(({ name }) => name) ?? [];
  const index = layers.indexOf(selectedLayer);
  if (index < 0) return;
  const last = layers.length - 1;
  const destinations = { front: last, forward: Math.min(last, index + 1), backward: Math.max(0, index - 1), back: 0 };
  const destination = destinations[direction];
  if (destination === index) return;
  const avatar = sceneOwner;
  const previous = sceneLayerOrder(widgetsByCharacter[avatar]?.order);
  const order = previous.filter((name) => name !== selectedLayer);
  const target = order.indexOf(layers[destination]);
  order.splice(target + (destination > index ? 1 : 0), 0, selectedLayer);
  rememberAdjustment({ order: previous }, { order }, ({ order: restored }) => saveLayerOrder(avatar, restored));
  saveLayerOrder(avatar, order);
}

function resizeCursor({ edgeX, edgeY }) {
  if (edgeX && edgeY) return edgeX === edgeY ? "nwse-resize" : "nesw-resize";
  if (edgeX) return "ew-resize";
  if (edgeY) return "ns-resize";
}

function resizeAxis(start, span, edge, delta, frameSize, margin, minimum, maximum) {
  const available = edge < 0 ? start + span - margin : frameSize - margin - start;
  const size = Math.min(available, maximum, Math.max(minimum, span + edge * delta));
  const position = edge < 0 ? start + span - size : start;
  const travel = frameSize - size - margin * 2;
  return { size, percent: travel > 0 ? roundPercent((position - margin) / travel * 100) : 50 };
}

function resizeWidget(widget, drag, dx, dy) {
  const { region, edgeX, edgeY, scaleX, scaleY, frameWidth, frameHeight } = drag;
  const { left, top, width, height, baseWidth, baseHeight, margin } = region;
  if (drag.name === "avatar") {
    // Project the drag onto the handle direction, keeping the center fixed.
    const rx = edgeX * width * scaleX / 2;
    const ry = edgeY * height * scaleY / 2;
    const factor = 1 + (dx * rx + dy * ry) / (rx * rx + ry * ry);
    widget.size = Math.max(25, Math.min(200, Math.round(drag.before.size * factor)));
    syncAvatarSize();
    return;
  }
  const isTicker = drag.name === "ticker";
  if (edgeX) {
    const resized = resizeAxis(left, width, edgeX, dx / scaleX, frameWidth, margin,
      baseWidth * (isTicker ? .3 : .25), baseWidth * (isTicker ? 1 : 5));
    widget[isTicker ? "width" : "widthScale"] = roundPercent(resized.size / baseWidth * 100);
    widget.x = resized.percent;
  }
  if (edgeY) {
    const resized = resizeAxis(top, height, edgeY, dy / scaleY, frameHeight, margin,
      baseHeight * (isTicker ? .03 : .25), baseHeight * (isTicker ? .45 : 5));
    widget[isTicker ? "height" : "heightScale"] = roundPercent(resized.size / baseHeight * 100);
    widget.y = resized.percent;
  }
}

function roundPercent(value) {
  return Math.round(value * 10) / 10;
}

function dragAdjustment(widget, name) {
  if (name === "avatar") return { x: widget.x, y: widget.y, size: widget.size ?? 100 };
  return name === "ticker"
    ? { x: widget.x, y: widget.y, width: widget.width, height: widget.height }
    : { x: widget.x, y: widget.y, widthScale: widget.widthScale ?? 100, heightScale: widget.heightScale ?? 100 };
}

function sceneItem(name, avatar) {
  if (name === "ticker") return ticker;
  return widgetsByCharacter[avatar]?.[name];
}

function startSceneItemDrag(hit, event) {
  const { region } = hit;
  const avatar = sceneOwner;
  if (region.name === "avatar") {
    const page = widgetsByCharacter[avatar] ??= {};
    page.avatar ??= { x: 50, y: 50 };
  }
  const item = sceneItem(region.name, avatar);
  if (!item) return;
  return {
    id: event.pointerId, x: event.clientX, y: event.clientY, avatar,
    name: region.name, before: dragAdjustment(item, region.name),
    ...hit, frameWidth: sceneLayout.width, frameHeight: sceneLayout.height, format: captureFormat.value,
    travelX: region.travelX * hit.scaleX, travelY: region.travelY * hit.scaleY
  };
}

function startSceneDrag(hit, event) {
  const drag = startSceneItemDrag(hit, event);
  if (!drag || selectedWidgets.length < 2 || !selectedWidgets.includes(drag.name)) return drag;
  const members = sceneLayout.regions
    .filter(({ name }) => selectedWidgets.includes(name))
    .map((region) => startSceneItemDrag({ ...hit, region, edgeX: 0, edgeY: 0 }, event))
    .filter(Boolean);
  if (members.length < 2) return drag;
  return {
    ...drag, edgeX: 0, edgeY: 0, members,
    minX: Math.max(...members.map(({ before, travelX }) => -before.x * travelX / 100)),
    maxX: Math.min(...members.map(({ before, travelX }) => (100 - before.x) * travelX / 100)),
    minY: Math.max(...members.map(({ before, travelY }) => -before.y * travelY / 100)),
    maxY: Math.min(...members.map(({ before, travelY }) => (100 - before.y) * travelY / 100))
  };
}

function moveSceneSelection(drag, point) {
  if (!drag.members) {
    moveSceneItem(drag, point);
    return;
  }
  if (drag.avatar !== sceneOwner || drag.format !== captureFormat.value) return;
  const dx = Math.max(drag.minX, Math.min(drag.maxX, point.clientX - drag.x));
  const dy = Math.max(drag.minY, Math.min(drag.maxY, point.clientY - drag.y));
  const destination = { clientX: drag.x + dx, clientY: drag.y + dy };
  for (const member of drag.members) moveSceneItem(member, destination);
}

function moveSceneItem(drag, point) {
  if (drag.format !== captureFormat.value || (drag.name !== "ticker" && drag.avatar !== sceneOwner)) return;
  const item = sceneItem(drag.name, drag.avatar);
  if (!item) return;
  const dx = point.clientX - drag.x;
  const dy = point.clientY - drag.y;
  if (drag.edgeX || drag.edgeY) {
    resizeWidget(item, drag, dx, dy);
  } else {
    if (drag.travelX > 0) item.x = draggedPercent(drag.before.x, dx, drag.travelX);
    if (drag.travelY > 0) item.y = draggedPercent(drag.before.y, dy, drag.travelY);
  }
  if (drag.name === "ticker") {
    tickerControls.x.value = String(item.x);
    tickerControls.y.value = String(item.y);
    tickerControls.width.value = String(item.width);
    tickerControls.height.value = String(item.height);
    tickerControls.x.disabled = item.width === 100;
  } else if (editingWidget === drag.name) {
    widgetX.value = String(item.x);
    widgetY.value = String(item.y);
    widgetWidth.value = String(item.widthScale ?? 100);
    widgetHeight.value = String(item.heightScale ?? 100);
  }
}

function saveSceneItemDrag({ name, avatar, before }) {
  if (name === "ticker") {
    rememberAdjustment(before, tickerSettings(), restoreTickerSettings);
    persistTicker();
  } else {
    const after = dragAdjustment(selectedWidget(name, avatar), name);
    rememberAdjustment(before, after, (changes) => applyWidgetData(changes, name, avatar));
    persistWidgets();
  }
}

function saveSceneDrag(drag) {
  if (!drag.members) {
    saveSceneItemDrag(drag);
    return;
  }
  const changed = drag.members.filter(({ name, avatar, before }) => {
    const item = sceneItem(name, avatar);
    return item && (item.x !== before.x || item.y !== before.y);
  });
  if (!changed.length) return;
  rememberUndo(() => {
    for (const { name, avatar, before: { x, y } } of changed) {
      if (name === "ticker") restoreTickerSettings({ x, y });
      else Object.assign(widgetsByCharacter[avatar][name], { x, y });
    }
    persistWidgets();
  });
  if (changed.some(({ name }) => name === "ticker")) persistTicker();
  persistWidgets();
}

function makeSceneDraggable(surface) {
  let drag;
  function updateCursor(event) {
    const hit = event && widgetAt(surface, event);
    const canResize = hit && !(selectedWidgets.length > 1 && selectedWidgets.includes(hit.region.name));
    if (drag?.marquee || (event?.shiftKey && !event.altKey)) surface.style.cursor = "crosshair";
    else if (drag) surface.style.cursor = resizeCursor(drag) ?? "grabbing";
    else if (event?.altKey && background) surface.style.cursor = "grab";
    else surface.style.cursor = hit ? (canResize && resizeCursor(hit) || "grab") : "crosshair";
    outlinedWidget = drag ? drag.name : hit?.region.name;
    drawWidgetSelection();
  }
  surface.addEventListener("pointerdown", (event) => {
    if (drag || event.button !== 0) return;
    const hit = event.shiftKey ? undefined : widgetAt(surface, event);
    if (event.altKey && background) {
      pauseBackgroundSlideshow();
      backgroundTransition = undefined;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, background };
    } else if (hit) {
      const { name } = hit.region;
      if (selectedWidgets.includes(name)) setWidgetSelection(selectedWidgets, name);
      else selectSceneLayer(name);
      drag = startSceneDrag(hit, event);
    } else {
      selectSceneLayer("");
      drag = { marquee: true, id: event.pointerId, x: event.clientX, y: event.clientY, origin: marqueePoint(surface, event) };
    }
    if (!drag) return;
    surface.setPointerCapture(event.pointerId);
    updateCursor(event);
  });
  surface.addEventListener("pointermove", (event) => {
    updateCursor(event);
    if (!drag || event.pointerId !== drag.id) return;
    if (drag.marquee) {
      updateMarquee(surface, drag, event);
    } else if (drag.name) {
      moveSceneSelection(drag, event);
    } else if (drag.background === background) {
      moveBackground(surface, event.clientX - drag.x, event.clientY - drag.y);
      drag.x = event.clientX;
      drag.y = event.clientY;
    }
  });
  surface.addEventListener("pointerup", (event) => {
    if (drag?.marquee && drag.id === event.pointerId) updateMarquee(surface, drag, event);
  });
  surface.addEventListener("pointerleave", () => { if (!drag) updateCursor(); });
  function finishDrag(event) {
    if (!drag || (event && event.pointerId !== drag.id)) return;
    if (drag.marquee) sceneMarquee.hidden = true;
    else if (drag.name) saveSceneDrag(drag);
    else saveBackgrounds();
    drag = undefined;
    updateCursor(event);
  }
  surface.addEventListener("lostpointercapture", finishDrag);
}

function draggedPercent(start, delta, travel) {
  return roundPercent(Math.min(100, Math.max(0, start + delta * 100 / travel)));
}

makeSceneDraggable(canvas);
layerChoice.addEventListener("change", () => selectSceneLayer(layerChoice.value));
for (const button of layerButtons) {
  button.addEventListener("click", () => moveSceneLayer(button.dataset.layerMove));
}
canvas.addEventListener("keydown", (event) => {
  const moves = { ArrowLeft: [-18, 0], ArrowRight: [18, 0], ArrowUp: [0, -18], ArrowDown: [0, 18] };
  const move = moves[event.key];
  if (!background || !move) return;
  event.preventDefault();
  pauseBackgroundSlideshow();
  backgroundTransition = undefined;
  moveBackground(canvas, ...move);
  saveBackgrounds();
});

import { neonDefaults, neonEditor } from "../neon-sign.mjs";

const widgetDefaults = {
  neon: { ...neonDefaults, x: 50, y: 4 },
  neon2: { ...neonDefaults, x: 50, y: 96 },
  avatar: { x: 50, y: 50, enabled: true },
  text: { x: 8, y: 8, text: "" },
  carpet: { x: 50, y: 90 },
  cat: { x: 7, y: 91 },
  cat2: { x: 93, y: 91, phase: 1230 },
  cheems: { x: 85, y: 92 },
  christmas: { x: 50, y: 5 },
  fireplace: { x: 96, y: 50 },
  coffee: { x: 4, y: 95 },
  candle: { x: 96, y: 95 },
  television: { x: 4, y: 48, source: "static" },
  retroTV: { x: 7, y: 88 },
  timer: { x: 96, y: 8, seconds: 60 },
  wheel: { x: 93, y: 45, options: "Option 1\nOption 2\nOption 3" },
  counter: { x: 7, y: 24, label: "", count: 0 }
};
const widgetNames = {
  neon: "Neon Sign 1", neon2: "Neon Sign 2",
  text: "Text overlay", ticker: "News ticker", cheems: "Cheems", cat: "Cat 1", cat2: "Cat 2", fireplace: "Fireplace",
  coffee: "Coffee table", candle: "Candle table", carpet: "Carpet", christmas: "Christmas lights", television: "Television",
  retroTV: "Retro TV", timer: "Countdown timer", wheel: "Spin wheel", counter: "Counter"
};
const graphics = ["avatar", "cat", "cat2", "cheems", "christmas", "carpet", "coffee", "fireplace", "candle", "television", "retroTV"];
const flipButtons = document.querySelectorAll("[data-flip]");
function graphicFlips() {
  return Object.fromEntries(graphics.map(name => {
    const { flipX, flipY } = selectedWidget(name);
    return [name, { flipX, flipY }];
  }));
}
function syncFlips() {
  for (const button of flipButtons) {
    button.disabled = !graphics.includes(selectedLayer);
    button.setAttribute("aria-pressed", String(!button.disabled && selectedWidget(selectedLayer)[button.dataset.flip]));
  }
}
for (const button of flipButtons) {
  button.onclick = () => {
    const axis = button.dataset.flip;
    updateWidgetData({ [axis]: !selectedWidget(selectedLayer)[axis] }, selectedLayer);
  };
}
const widgetCards = new Map();
const televisionShares = new Map();
const televisionMessages = new Map();
let televisionRequest;
let widgetsByCharacter = {};
try {
  widgetsByCharacter = JSON.parse(localStorage.getItem("avatar-studio-widgets")) ?? {};
} catch {
  // Widgets are still available in the current session.
}

function selectedWidget(name = editingWidget, avatar = sceneOwner) {
  return { flipX: false, flipY: false, size: 100, widthScale: 100, heightScale: 100, enabled: false, ...widgetDefaults[name],
    ...widgetsByCharacter[avatar]?.[name] };
}

const avatarSize = element("avatar-size");
function syncAvatarSize() {
  avatarSize.value = selectedWidget("avatar").size;
  element("avatar-scale").value = avatarSize.value + "%";
}
syncAvatarSize();
avatarSize.addEventListener("input", () => {
  updateWidgetData({ size: avatarSize.valueAsNumber }, "avatar", avatarSize);
});
avatarSize.addEventListener("change", () => { undoEditGroup = undefined; });
element("avatar-reset").addEventListener("click", () => updateWidgetData({ size: 100 }, "avatar"));

const inspectNeon = neonEditor(element("neon-options"), (patch, control) => {
  updateWidgetData(patch, editingWidget, control);
}, true);
element("neon-options").addEventListener("change", () => { undoEditGroup = undefined; });

function syncWidgetControls() {
  const name = editingWidget;
  inspectNeon(name === "neon" || name === "neon2" ? selectedWidget() : null);
  widgetEditorTitle.textContent = widgetNames[name];
  widgetSettings.hidden = name === "ticker";
  tickerSettingsPanel.hidden = name !== "ticker";
  if (name === "ticker") return;
  const widget = selectedWidget();
  widgetTextControl.hidden = name !== "text";
  timerControl.hidden = name !== "timer";
  wheelControl.hidden = name !== "wheel";
  counterControl.hidden = name !== "counter";
  televisionControl.hidden = name !== "television";
  if (name === "television") televisionSource.value = widget.source;
  widgetText.value = widget.text ?? "";
  timerSeconds.value = String(widget.seconds ?? 60);
  wheelEntries.value = widget.options ?? "";
  counterLabel.value = widget.label ?? "";
  counterValue.value = String(widget.count ?? 0);
  widgetX.value = String(widget.x);
  widgetY.value = String(widget.y);
  widgetSize.value = String(widget.size);
  widgetWidth.value = String(widget.widthScale);
  widgetHeight.value = String(widget.heightScale);
  syncWidgetActionStatus();
}

function rememberAdjustment(before, after, restore, group) {
  const changed = Object.entries(before).filter(([key, value]) => after[key] !== value);
  if (changed.length) rememberUndo(() => restore(Object.fromEntries(changed)), group);
}

function rememberUndo(restore, group) {
  if (group && group === undoEditGroup) return;
  undoEditGroup = group;
  widgetHistory.push(restore);
  if (widgetHistory.length > 60) widgetHistory.shift();
  widgetUndo.disabled = false;
}

function undoWidgetAdjustment() {
  const restore = widgetHistory.pop();
  if (!restore) return false;
  undoEditGroup = undefined;
  restore();
  widgetUndo.disabled = !widgetHistory.length;
  syncWidgetControls();
  syncWidgetCards();
  return true;
}

function applyWidgetData(changes, name, avatar = sceneOwner) {
  const widgets = widgetsByCharacter[avatar] ??= {};
  widgets[name] = { ...selectedWidget(name, avatar), ...changes };
  if (name === "avatar" && avatar === sceneOwner) syncAvatarSize();
  if (name === "television" && (changes.enabled === false || changes.source === "static")) {
    if (televisionRequest?.avatar === avatar) televisionRequest.cancelled = true;
    stopTelevisionShare(avatar);
    televisionMessages.delete(avatar);
  }
  persistWidgets();
  syncFlips();
  const catVisibility = (name === "cat" || name === "cat2") && "enabled" in changes;
  if (catVisibility) syncCats();
  if (catVisibility || "flipX" in changes || "flipY" in changes) broadcastPublisher.refresh?.();
  syncWidgetActionStatus();
}

function updateWidgetData(changes, name = editingWidget, group) {
  const avatar = sceneOwner;
  const previous = selectedWidget(name, avatar);
  const before = Object.fromEntries(Object.keys(changes).map((key) => [key, previous[key]]));
  rememberAdjustment(before, changes, (restored) => applyWidgetData(restored, name, avatar), group);
  applyWidgetData(changes, name, avatar);
}

function saveWidget(event) {
  updateWidgetData({
    x: Number(widgetX.value), y: Number(widgetY.value),
    size: Number(widgetSize.value), widthScale: Number(widgetWidth.value), heightScale: Number(widgetHeight.value),
    ...(editingWidget === "text" ? { text: widgetText.value } : {})
  }, editingWidget, event.currentTarget);
}

function persistWidgets() {
  try {
    localStorage.setItem("avatar-studio-widgets", JSON.stringify(widgetsByCharacter));
  } catch {
    // Keep the changes in the current session.
  }
}

for (const control of [widgetText, widgetX, widgetY, widgetSize, widgetWidth, widgetHeight]) {
  control.addEventListener("input", saveWidget);
}

function setStatusText(target, value) {
  if (target.dataset.sourceText === value) return;
  target.dataset.sourceText = value;
  target.textContent = value;
}

function syncWidgetActionStatus() {
  if (!widgetEditor.open) return;
  const now = Date.now();
  if (editingWidget === "timer") {
    const widget = selectedWidget();
    const remaining = timerRemaining(widget, now);
    const running = widget.deadline > now;
    setStatusText(timerStatus, formatTimer(remaining));
    setStatusText(timerToggle, running ? "Pause" : remaining > 0 && widget.remaining !== undefined ? "Resume" : "Start");
  }
  if (editingWidget === "wheel") {
    const widget = selectedWidget();
    const spinning = widget.spinEndsAt > now;
    const canSpin = wheelOptionCountIsValid(wheelOptions(widget.options));
    wheelEntries.disabled = spinning;
    wheelSpin.disabled = spinning || !canSpin;
    const status = canSpin ? widget.winner ?? "" : t("wheelLimits");
    setStatusText(wheelStatus, spinning ? t("Spinning") : status);
  }
  if (editingWidget === "television") syncTelevisionStatus();
}

function syncTelevisionStatus() {
  const widget = selectedWidget("television");
  televisionShare.hidden = widget.source !== "live";
  if (televisionShare.hidden) return;
  const share = televisionShares.get(sceneOwner);
  const supported = typeof navigator.mediaDevices?.getDisplayMedia === "function";
  televisionChoose.disabled = !widget.enabled || !supported || Boolean(televisionRequest);
  televisionStop.hidden = !share;
  setStatusText(televisionChoose, share ? "Change window or screen" : "Choose window or screen");
  let status = televisionMessages.get(sceneOwner);
  if (!widget.enabled) status = "Add Television to the scene to share a source.";
  else if (!supported) status = "Screen sharing is unavailable here. Open Avatar Studio in Edge or Chrome.";
  else if (televisionRequest?.avatar === sceneOwner) status = "Waiting for the browser’s source picker…";
  else if (!status && !share) status = "Choose the B-roll output window or a screen.";
  else if (!status) status = share.track.muted || share.video.readyState < 2
    ? "Waiting for video from the shared source…"
    : "Sharing live video.";
  setStatusText(televisionStatus, status);
}

function stopTelevisionShare(avatar) {
  const share = televisionShares.get(avatar);
  if (!share) return;
  televisionShares.delete(avatar);
  share.track.stop();
  share.video.srcObject = null;
}

televisionSource.addEventListener("change", () => {
  updateWidgetData({ source: televisionSource.value }, "television");
});

televisionChoose.addEventListener("click", async () => {
  if (televisionChoose.disabled) return;
  const avatar = sceneOwner;
  const request = televisionRequest = { avatar };
  televisionMessages.delete(avatar);
  syncWidgetActionStatus();
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: "window" }, audio: false, selfBrowserSurface: "exclude"
    });
    const [track] = stream.getVideoTracks();
    if (request.cancelled || track?.readyState !== "live") {
      for (const streamTrack of stream.getTracks()) streamTrack.stop();
      if (!request.cancelled) televisionMessages.set(avatar, "The selected source ended. Choose another window or screen.");
      return;
    }

    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    stopTelevisionShare(avatar);
    const share = { track, video };
    televisionShares.set(avatar, share);
    const endShare = (message) => {
      if (televisionShares.get(avatar) !== share) return;
      stopTelevisionShare(avatar);
      televisionMessages.set(avatar, message);
      syncWidgetActionStatus();
    };
    track.addEventListener("ended", () => endShare("Sharing ended. Choose a window or screen to reconnect."), { once: true });
    video.play().catch(() => endShare("The shared source could not play. Choose a window or screen to retry."));
  } catch (error) {
    if (!request.cancelled) televisionMessages.set(avatar, error.name === "NotAllowedError"
      ? "No new source was shared."
      : "Could not share that source. Choose a window or screen to retry.");
  } finally {
    televisionRequest = undefined;
    syncWidgetActionStatus();
  }
});

televisionStop.addEventListener("click", () => {
  const avatar = sceneOwner;
  if (televisionRequest?.avatar === avatar) televisionRequest.cancelled = true;
  stopTelevisionShare(avatar);
  televisionMessages.delete(avatar);
  syncWidgetActionStatus();
  if (!televisionChoose.disabled) televisionChoose.focus();
});

timerSeconds.addEventListener("change", () => {
  const seconds = Math.min(5999, Math.max(1, Math.round(timerSeconds.valueAsNumber || 60)));
  timerSeconds.value = String(seconds);
  updateWidgetData({ seconds, remaining: undefined, deadline: 0 });
});
function toggleTimer() {
  const widget = selectedWidget("timer");
  const now = Date.now();
  const remaining = timerRemaining(widget, now);
  if (widget.deadline > now) applyWidgetData({ remaining, deadline: 0 }, "timer");
  else applyWidgetData({ deadline: now + (remaining || widget.seconds * 1000) }, "timer");
}
timerToggle.addEventListener("click", toggleTimer);
timerReset.addEventListener("click", () => applyWidgetData({ remaining: undefined, deadline: 0 }, "timer"));

wheelEntries.addEventListener("input", () => updateWidgetData({
  options: wheelEntries.value, winner: "", rotation: 0, spinEndsAt: 0
}, "wheel", wheelEntries));
function spinWheel() {
  const widget = selectedWidget("wheel");
  const options = wheelOptions(widget.options);
  const now = Date.now();
  if (!wheelOptionCountIsValid(options) || widget.spinEndsAt > now) return;
  const turn = Math.PI * 2;
  const selected = Math.floor(Math.random() * options.length);
  const from = (widget.rotation ?? 0) % turn;
  const target = (options.length - selected) % options.length * turn / options.length;
  applyWidgetData({
    from, rotation: from + (target - from + turn) % turn + turn * 5,
    winner: options[selected], spinStartedAt: now, spinEndsAt: now + 3400
  }, "wheel");
}
wheelSpin.addEventListener("click", spinWheel);

function setCounter(value, update = updateWidgetData) {
  const count = Math.min(999999, Math.max(-999999, Math.round(value || 0)));
  if (editingWidget === "counter") counterValue.value = String(count);
  update({ count }, "counter");
}

counterLabel.addEventListener("input", () => updateWidgetData({ label: counterLabel.value }, "counter", counterLabel));
counterValue.addEventListener("change", () => setCounter(counterValue.valueAsNumber));
element("widget-counter-minus").addEventListener("click", () => setCounter(selectedWidget().count - 1));
element("widget-counter-plus").addEventListener("click", () => setCounter(selectedWidget().count + 1));
element("widget-counter-reset").addEventListener("click", () => setCounter(0));

try {
  const saved = JSON.parse(localStorage.getItem("avatar-studio-ticker"));
  if (saved) {
    for (const [name, control] of Object.entries(tickerControls)) {
      if (saved[name] === undefined) continue;
      if (control.type === "checkbox") control.checked = Boolean(saved[name]);
      else control.value = String(saved[name]);
    }
    tickerControls.messages.value = tickerControls.messages.value.slice(0, tickerControls.messages.maxLength);
  }
} catch {
  // A ticker can still be configured for the current session.
}
function tickerSettings() {
  return Object.fromEntries(Object.entries(tickerControls).map(([name, control]) => {
    if (control.type === "range") return [name, control.valueAsNumber];
    if (control.type === "checkbox") return [name, control.checked];
    return [name, control.value];
  }));
}

function updateTicker() {
  const settings = tickerSettings();
  const messages = settings.messages.split(/\r?\n/).map((message) => message.trim()).filter(Boolean);
  const now = performance.now();
  tickerControls.x.disabled = settings.width === 100;
  ticker = settings.enabled && messages.length ? {
    ...settings,
    text: messages.join("   •   "),
    startedAt: now,
    distance: ticker ? tickerDistanceAt(ticker, now) : 0,
    velocity: settings.paused ? 0 : settings.speed * (settings.direction === "right" ? -1 : 1)
  } : undefined;
}

function persistTicker() {
  lastTickerSettings = tickerSettings();
  try {
    localStorage.setItem("avatar-studio-ticker", JSON.stringify(lastTickerSettings));
  } catch {
    // The live ticker does not depend on browser storage.
  }
}

function restoreTickerSettings(changes) {
  for (const [name, value] of Object.entries(changes)) {
    const control = tickerControls[name];
    if (control.type === "checkbox") control.checked = value;
    else control.value = String(value);
  }
  updateTicker();
  persistTicker();
}

function editTicker(group) {
  rememberAdjustment(lastTickerSettings, tickerSettings(), restoreTickerSettings, group);
  updateTicker();
  persistTicker();
}

for (const control of Object.values(tickerControls)) {
  control.addEventListener("input", () => editTicker(control));
}
lastTickerSettings = tickerSettings();
updateTicker();

function toggleWidgetPower(name) {
  applyWidgetData({ powered: selectedWidget(name).powered === false }, name);
}

const captureActions = {
  fireplace: () => toggleWidgetPower("fireplace"),
  candle: () => toggleWidgetPower("candle"),
  television: () => toggleWidgetPower("television"),
  timer: toggleTimer,
  wheel: spinWheel,
  counter: () => setCounter(selectedWidget("counter").count + 1, applyWidgetData),
  ticker: () => restoreTickerSettings({ paused: !tickerControls.paused.checked })
};

function syncCats() {
  for (const button of liveControls?.cats ?? []) {
    button.setAttribute("aria-pressed", String(selectedWidget(button.dataset.cat).enabled));
  }
}

function syncWidgetCards() {
  syncCats();
  syncFlips();
  for (const [name, { card, add, remove, edit }] of widgetCards) {
    const visible = name === "ticker" ? tickerControls.enabled.checked : selectedWidget(name).enabled;
    card.classList.toggle("is-visible", visible);
    add.disabled = visible;
    remove.disabled = !visible;
    edit.setAttribute("aria-expanded", String(widgetEditor.open && editingWidget === name));
  }
}

function openWidgetEditor(name, focusField) {
  editingWidget = name;
  syncWidgetControls();
  if (!widgetEditor.open) widgetEditor.show();
  syncWidgetActionStatus();
  syncWidgetCards();
  (focusField ?? widgetEditorClose).focus({ preventScroll: true });
}

function closeWidgetEditor(focusTarget = widgetCards.get(editingWidget).edit) {
  widgetEditor.close();
  syncWidgetCards();
  focusTarget.focus({ preventScroll: true });
}

function setWidgetVisible(name, visible) {
  if (name === "ticker") {
    tickerControls.enabled.checked = visible;
    editTicker();
  } else {
    updateWidgetData({ enabled: visible }, name);
  }
  syncWidgetCards();
}

function widgetCardButton(symbol, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = symbol;
  button.title = label;
  button.setAttribute("aria-label", label);
  return button;
}

for (const [name, label] of Object.entries(widgetNames)) {
  const card = document.createElement("li");
  const title = document.createElement("span");
  const actions = document.createElement("div");
  card.className = "widget-card";
  title.textContent = label;
  actions.className = "widget-card-actions";
  const add = widgetCardButton("+", `Add ${label}`);
  const remove = widgetCardButton("🗑", `Remove ${label}`);
  const edit = widgetCardButton("✎", `Edit ${label}`);
  edit.setAttribute("aria-controls", widgetEditor.id);
  add.addEventListener("click", () => {
    setWidgetVisible(name, true);
    if (name === "neon" || name === "neon2") openWidgetEditor(name, element("neon-options").querySelector("input"));
    else if (name === "text" && !selectedWidget(name).text.trim()) openWidgetEditor(name, widgetText);
    else if (name === "ticker" && !ticker) openWidgetEditor(name, tickerControls.messages);
    else edit.focus({ preventScroll: true });
  });
  remove.addEventListener("click", () => {
    setWidgetVisible(name, false);
    if (widgetEditor.open && editingWidget === name) closeWidgetEditor(add);
    else add.focus({ preventScroll: true });
  });
  edit.addEventListener("click", () => {
    if (widgetEditor.open && editingWidget === name) closeWidgetEditor();
    else openWidgetEditor(name);
  });
  actions.append(add, remove, edit);
  card.append(title, actions);
  widgetBoard.append(card);
  widgetCards.set(name, { card, add, remove, edit });
}
widgetEditorClose.addEventListener("click", () => closeWidgetEditor());
widgetUndo.addEventListener("click", undoWidgetAdjustment);
for (const eventName of ["change", "focusout"]) {
  document.addEventListener(eventName, (event) => {
    if (event.target === undoEditGroup) undoEditGroup = undefined;
  });
}
document.addEventListener("keydown", (event) => {
  if (element("reaction-catalog").open) return;
  if (event.key === "Escape") {
    if (widgetEditor.open) {
      event.preventDefault();
      closeWidgetEditor();
    } else if (selectedLayer) {
      event.preventDefault();
      selectSceneLayer("");
    }
    return;
  }
  const key = event.key.toLowerCase();
  if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || (key !== "z" && key !== "c")) return;
  if (event.target.closest?.('textarea, [contenteditable], input:not([type=range], [type=checkbox], [type=color])')) return;
  if (key === "c" && window.getSelection()?.isCollapsed === false) return;
  if (undoWidgetAdjustment()) event.preventDefault();
});
syncWidgetCards();

setupNavigation();
document.addEventListener("languagechange", syncWidgetActionStatus);
setupLanguage();
refreshFavorites = setupFavorites({ storage, playReaction, stopReaction, kinds: [...reactionDurations.keys()] });
refreshFavorites(reaction);
activateBackgroundPlaylist();
if (new URLSearchParams(location.search).get("broadcast") !== "1") {
  openAvatarWindow();
  if (!launcherPinsControls) openLiveControls();
}
restoreBackground();
startCamera();
startMic();
