import { getTimeline, getPosition, getFrame } from './timeline.js';

const stage = document.querySelector('#stage');
const flash = document.createElement('div');
flash.className = 'flash';
stage.append(flash);

let live = null;
let timeline;
let revision = -1;
let lastAnimationFrame = performance.now();
const layers = new Map();

async function refresh() {
  try {
    const response = await fetch('/api/state', { cache: 'no-store' });
    if (!response.ok) return;
    const state = await response.json();
    if (state.revision === revision) return;
    revision = state.revision;
    live = state.live;
    timeline = live ? getTimeline(live.section) : null;
  } catch {
    // Keep the current section running through a temporary connection interruption.
  }
}

async function poll() {
  await refresh();
  setTimeout(poll, 250);
}

function getLayer(item) {
  if (layers.has(item.id)) return layers.get(item.id);
  const element = document.createElement('div');
  element.className = 'layer';
  const video = item.kind === 'video';
  const media = document.createElement(video ? 'video' : 'img');
  if (video) {
    media.muted = true;
    media.defaultMuted = true;
    media.playsInline = true;
    media.preload = 'auto';
  } else {
    media.alt = '';
  }
  media.src = '/media/' + item.key;
  element.append(media);
  stage.append(element);
  const layer = { element, media, video, lastActive: null, playPending: false };
  layers.set(item.id, layer);
  return layer;
}

function motionAt(motion, fraction) {
  const progress = Math.max(0, Math.min(1, fraction));
  switch (motion) {
    case 'zoom-in': return `scale(${1 + .16 * progress})`;
    case 'zoom-out': return `scale(${1.16 - .16 * progress})`;
    case 'pan': return `translateX(${(progress - .5) * 10}%) scale(1.13)`;
    case 'pulse': return `scale(${1 + .17 * Math.sin(Math.PI * progress) ** 0.7})`;
    default: return 'none';
  }
}

function syncVideo(layer, seconds, playing, active) {
  const { media } = layer;
  if (!layer.video || media.readyState < 1 || !Number.isFinite(media.duration)) return;
  const target = Math.max(0, Math.min(seconds, media.duration - .05));
  const roleChanged = layer.lastActive !== active;
  layer.lastActive = active;
  if (!media.seeking && (roleChanged || Math.abs(media.currentTime - target) > (playing ? .38 : .09))) {
    media.currentTime = target;
  }
  if (!playing) {
    if (!media.paused) media.pause();
  } else if (media.paused && !layer.playPending) {
    layer.playPending = true;
    media.play().catch(() => {}).finally(() => { layer.playPending = false; });
  }
}

function show(entry, elapsed, top, opacity = 1, transform = 'none') {
  const layer = getLayer(entry.item);
  layer.element.style.display = 'block';
  layer.element.style.zIndex = top ? '2' : '1';
  layer.element.style.opacity = opacity;
  layer.element.style.transform = transform;
  layer.media.style.objectFit = live.section.fit;
  layer.media.style.transform = motionAt(live.section.motion, elapsed / entry.duration);
  syncVideo(layer, elapsed, top && live.playing, top);
}

function clean(visible, keep) {
  for (const [id, layer] of layers) {
    if (visible.has(id)) continue;
    if (layer.video) layer.media.pause();
    layer.lastActive = null;
    if (keep.has(id)) {
      layer.element.style.display = 'none';
    } else {
      if (layer.video) {
        layer.media.removeAttribute('src');
        layer.media.load();
      }
      layer.element.remove();
      layers.delete(id);
    }
  }
}

function render() {
  const visible = new Set();
  const keep = new Set();
  flash.style.display = 'none';
  if (timeline?.total > 0) {
    const { entries } = timeline;
    const { index, entry, elapsed, start } = getFrame(timeline, getPosition(live));
    const next = entries[(index + 1) % entries.length];
    const previous = entries[(index + entries.length - 1) % entries.length];
    const duration = Math.min(live.section.transitionMs / 1000, entry.duration * .7);
    const type = live.section.transition;
    const incoming = getLayer(entry.item);
    const ready = incoming.video ? incoming.media.readyState >= 2 : incoming.media.complete && incoming.media.naturalWidth;
    let opacity = 1;
    let transform = 'none';
    if (entries.length > 1 && start > live.transitionFrom && type !== 'cut' && (elapsed < duration || !ready)) {
      const time = Math.min(1, elapsed / duration);
      const progress = ready ? 1 - (1 - time) ** 2 : 0;
      show(previous, previous.duration, false);
      visible.add(previous.item.id);
      if (type === 'slide') transform = `translateX(${(1 - progress) * 100}%)`;
      else {
        opacity = progress;
        if (type === 'push') transform = `scale(${1.18 - .18 * progress})`;
        if (type === 'flash' && ready && elapsed < duration) {
          flash.style.display = 'block';
          flash.style.opacity = .5 * Math.sin(Math.PI * time);
        }
      }
    }
    show(entry, elapsed, true, opacity, transform);
    visible.add(entry.item.id);
    getLayer(next.item);
    keep.add(next.item.id);
    keep.add(previous.item.id);
  }
  clean(visible, keep);
}

function animate(now) {
  lastAnimationFrame = now;
  render();
  requestAnimationFrame(animate);
}

// Some capture surfaces suspend animation frames when they lose visibility.
setInterval(() => {
  if (performance.now() - lastAnimationFrame > 150) render();
}, 100);
document.addEventListener('visibilitychange', render);

if (new URLSearchParams(location.search).get('window') === '1') {
  stage.addEventListener('dblclick', () => {
    const fullscreen = document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen();
    fullscreen.catch(() => {});
  });
}

poll();
requestAnimationFrame(animate);
