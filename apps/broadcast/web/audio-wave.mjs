// Editor-only peak history. Keep the existing signal paths and never route a tap to speakers.
const taps = new WeakMap();
const views = new WeakMap();
const bars = 78;

function peakAt(node, tick) {
  if (!node) return 0;
  let tap = taps.get(node);
  if (!tap) {
    const analyser = node.getFloatTimeDomainData ? node : node.context.createAnalyser();
    if (analyser !== node) {
      analyser.fftSize = 2048;
      node.connect(analyser);
    }
    tap = { analyser, samples: new Float32Array(analyser.fftSize) };
    taps.set(node, tap);
  }
  if (tap.tick !== tick) {
    tap.analyser.getFloatTimeDomainData(tap.samples);
    let peak = 0;
    for (const sample of tap.samples) peak = Math.max(peak, Math.abs(sample));
    tap.peak = peak;
    tap.tick = tick;
  }
  return tap.peak;
}

export function audioWave(node, level = () => 1) {
  const canvas = document.createElement('canvas');
  canvas.className = 'audio-wave';
  canvas.width = bars * 4;
  canvas.height = 40;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.title = 'Señal reciente · El audio más reciente aparece a la derecha';
  views.set(canvas, { node, level, history: new Float32Array(bars), cursor: 0 });
  return canvas;
}

function paint(canvas, tick) {
  const view = views.get(canvas);
  if (!view) return;
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || bounds.bottom <= 0 || bounds.top >= innerHeight ||
      bounds.right <= 0 || bounds.left >= innerWidth) return;
  const node = view.node();
  if (view.previous !== node || tick - view.last > 300) view.history.fill(0);
  view.previous = node;
  view.last = tick;
  const level = view.level();
  const peak = level > 0 ? peakAt(node, tick) * level : 0;
  view.history[view.cursor] = peak;
  view.cursor = (view.cursor + 1) % bars;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#36504c';
  ctx.fillRect(0, 19, canvas.width, 2);
  for (let i = 0; i < bars; i++) {
    const amplitude = view.history[(view.cursor + i) % bars];
    if (amplitude < .001) continue;
    const height = Math.min(19, Math.ceil(19 * Math.log1p(40 * amplitude) / Math.log(41)));
    ctx.fillStyle = amplitude >= .98 ? '#ff727b' : amplitude >= .8 ? '#ffca65' : '#72dbb8';
    ctx.fillRect(i * 4, 20 - height, 3, height * 2);
  }
}

setInterval(() => {
  if (document.hidden) return;
  const now = performance.now();
  for (const canvas of document.querySelectorAll('canvas.audio-wave')) paint(canvas, now);
}, 65);
