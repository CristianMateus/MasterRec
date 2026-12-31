import { trackPeak } from './audio-peaks.mjs';
import { createDesk } from './desk.mjs';
import { resolveEntry } from './episodes.mjs';
import { animations, clamp, composite, interpolateBox, participates, progress, smooth, titleCard, transitions, withMotion } from './motion.mjs';
import { newCue, presets, sequence } from './sequences.mjs';
import { cueEditor } from './cue-editor.mjs';
import { addMedia } from './project-store.mjs';

const $ = id => document.getElementById(id);
const phases = ['in', 'emphasis', 'out'];
const duration = input => Math.max(100, Math.min(5000, Number(input.value) || 600));
const status = message => { $('direction-status').textContent = message; };
const background = ctx => {
  ctx.fillStyle = '#0b1010';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
};

export function createDirection({ scene, scenes, layouts, sources, ordered, visual, edit, save, switchScene,
  locked, addWheel, openSources, streamTools, soundboard, library, audio, volume, paint }) {
  let now = performance.now(), change, runner, title, dim = 0, stinger, assetId, rehearsal;
  const motions = new Map();
  const sounds = new Set();
  const sourceSelect = $('motion-source');
  const selected = () => sources.find(item => item.id === sourceSelect.value);
  const visuals = () => sources.filter(visual);
  const active = () => [...layouts.values()].filter(layout => participates(layout, scene()));
  const targets = source => active().filter(({ format }) => source && source.boxes[format].included !== false &&
    ($('motion-format').value === 'both' || $('motion-format').value === format));
  const desk = createDesk({ scene, scenes, switchScene, addWheel, openSources });
  const editor = cueEditor({ scene, scenes, sources: visuals, soundboard, save, launch, cancel, show: desk.show });
  for (const [key, text] of Object.entries(transitions)) $('transition').add(new Option(text, key));
  for (const phase of phases) for (const [key, text] of Object.entries(animations)) {
    $('motion-' + phase).add(new Option(text, key));
  }

  function readMotion() {
    const source = selected();
    const formats = targets(source);
    const config = source?.boxes[formats[0]?.format]?.motion;
    for (const phase of phases) $('motion-' + phase).value = config?.[phase] ?? (phase === 'emphasis' ? 'zoom' : 'none');
    $('motion-ms').value = config?.ms ?? 600;
    for (const id of ['motion-in', 'motion-emphasis', 'motion-out', 'motion-ms', 'animate', 'test-motion']) {
      $(id).disabled = !formats.length;
    }
  }
  function refresh() {
    const previous = sourceSelect.value;
    sourceSelect.replaceChildren(...visuals().map(source => new Option(source.name, source.id, false, source.id === previous)));
    for (const option of $('motion-format').options) {
      option.disabled = option.value !== 'both' && !active().some(({ format }) => format === option.value && selected()?.boxes[format]?.included !== false);
    }
    if ($('motion-format').selectedOptions[0]?.disabled) $('motion-format').value = 'both';
    readMotion();
    editor.steps();
    desk.refresh();
    const wheelFormats = active().filter(({ format }) => ordered(format).some(source =>
      source.kind === 'wheel' && source.boxes[format].visible)).map(layout => layout.format);
    streamTools.wheelScope(wheelFormats, sources.some(source => source.kind === 'wheel'));
    if (scope && streamTools.presentation && !active().some(({ format }) => scoped(format) &&
      ordered(format).some(source => source.kind === 'wheel' && source.boxes[format].visible))) cancel();
  }
  sourceSelect.onchange = refresh;
  $('motion-format').onchange = readMotion;
  for (const id of ['motion-ms', ...phases.map(phase => 'motion-' + phase)]) $(id).onchange = () => {
    const source = selected();
    const key = id.slice(7);
    edit(() => {
      for (const { format } of targets(source)) {
        const box = source.boxes[format];
        box.motion ??= {};
        box.motion[key] = key === 'ms' ? duration($(id)) : $(id).value;
      }
    });
    readMotion();
  };

  function animate(source, phase, formats, start = performance.now()) {
    let longest = 0;
    for (const { format } of formats) {
      const box = source.boxes[format];
      motions.delete(box);
      if (box.included === false || (!box.visible && phase !== 'out')) continue;
      const kind = box.motion?.[phase] ?? (phase === 'emphasis' ? 'zoom' : 'none');
      if (kind === 'none') continue;
      const ms = box.motion?.ms ?? 600;
      motions.set(box, { kind, phase, start, ms });
      longest = Math.max(ms, longest);
    }
    return longest;
  }
  $('animate').onclick = () => {
    if (!animate(selected(), 'emphasis', targets(selected()))) status('Elige una fuente visible con énfasis.');
  };

  const entryFor = (next, override) => resolveEntry({ kind: $('transition').value, ms: duration($('duration')) }, next?.entry, override);
  function prepare(next, override) {
    const { kind, ms } = entryFor(next, override);
    if (!scene() || scene() === next || kind === 'cut') return;
    status('');
    const frames = new Map();
    for (const layout of layouts.values()) {
      const { format } = layout;
      if (!next.outputs[format].enabled || (!layout.program && !participates(layout, scene()))) continue;
      const layers = layout.program?.layers ?? ordered(format).map(source => ({ source, box: source.boxes[format], text: source.text }));
      const previous = layers.filter(({ source, box }) => visibleLayer(source, box));
      frames.set(format, {
        scene: layout.program?.scene ?? scene(),
        layers: previous.map(({ source, text, box }) => ({ source: { ...source }, text, box: structuredClone(box) }))
      });
    }
    if (!frames.size) return;
    const video = kind === 'stinger' && stinger?.readyState >= 2 && Number.isFinite(stinger.duration) ? stinger : null;
    if (kind === 'stinger' && !video) status('Stinger no disponible. Se usará fundido.');
    change = { frames, kind: kind === 'stinger' && !video ? 'fade' : kind, video, cut: Number($('cut-point').value) / 100,
      ms: video ? video.duration * 1000 : ms };
  }
  function ready() {
    if (!change) return;
    change.start = performance.now();
    if (change.video) {
      const state = change;
      state.video.currentTime = 0;
      state.video.play().catch(() => { state.kind = 'fade'; });
    }
  }
  function visibleLayer(source, box) {
    return box.visible && visual(source) && box.included !== false;
  }
  function layer(ctx, source, box, text, chat, format, alpha = 1, motion) {
    const draw = () => paint(ctx, ctx.canvas, source, box, text, chat);
    ctx.save();
    try {
      ctx.globalAlpha *= alpha;
      if (motion) withMotion(ctx, box, format, { ...motion, t: progress(now, motion.start, motion.ms) }, draw);
      else draw();
    } finally { ctx.restore(); }
  }

  function render(ctx, format, layers, chat) {
    const from = change?.frames.get(format);
    const t = !from ? 1 : change.start === undefined ? 0 : progress(now, change.start, change.ms);
    const smart = from && change.kind === 'smart' && t < 1;
    const previous = () => {
      // Fade the outgoing scene as a single image, including opaque overlapping layers.
      const grouped = ctx.globalAlpha < 1 || ctx.filter !== 'none';
      if (grouped && (!from.buffer || from.buffer.width !== ctx.canvas.width || from.buffer.height !== ctx.canvas.height)) {
        from.buffer = new OffscreenCanvas(ctx.canvas.width, ctx.canvas.height);
      }
      const target = grouped ? from.buffer.getContext('2d') : ctx;
      background(target);
      const oldChat = { ...chat, scene: from.scene };
      for (const item of from.layers) layer(target, item.source, item.box, item.text, oldChat, format);
      if (grouped) ctx.drawImage(from.buffer, 0, 0);
    };
    if (from && t === 0) return previous();
    const wheel = scoped(format) && streamTools.presentation;
    const wheelLayer = wheel && layers.find(source => source.kind === 'wheel' && source.boxes[format].visible);
    const next = () => {
      background(ctx);
      if (smart) {
        const oldChat = { ...chat, scene: from.scene };
        for (const item of from.layers) {
          if (!layers.some(source => source.id === item.source.id && source.boxes[format].visible)) {
            layer(ctx, item.source, item.box, item.text, oldChat, format, 1 - smooth(t));
          }
        }
      }
      for (const source of layers) {
        const box = source.boxes[format];
        const motion = motions.get(box);
        if ((!visibleLayer(source, box) && motion?.phase !== 'out') || (wheel && source.kind === 'wheel')) continue;
        const old = smart && from.layers.find(item => item.source.id === source.id);
        const position = old ? interpolateBox(old.box, box, smooth(t)) : box;
        if (old && (old.box.effects?.circle !== box.effects?.circle || old.box.effects?.frameId !== box.effects?.frameId)) {
          layer(ctx, source, { ...position, effects: old.box.effects }, source.text, chat, format, 1 - smooth(t));
          layer(ctx, source, position, source.text, chat, format, smooth(t));
          continue;
        }
        layer(ctx, source, position, source.text, chat, format, smart && !old ? smooth(t) : 1, motion);
      }
      if (dim && scoped(format) && (!wheel || wheelLayer)) {
        ctx.fillStyle = 'rgba(0,0,0,' + dim + ')';
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      }
      if (wheelLayer) {
        const box = wheelLayer.boxes[format];
        const effect = wheel.exit ? { phase: 'out', kind: 'zoom', t: progress(now, wheel.exit, wheel.ms) } :
          { phase: 'in', kind: 'pop', t: progress(now, wheel.start, 600) };
        withMotion(ctx, box, format, effect, () => streamTools.drawPresentation(ctx, box, now));
      }
      if (scoped(format) && title) titleCard(ctx, title.value, title.hold ? .5 : progress(now, title.start, title.ms));
    };
    if (from && !smart && t < 1) composite(ctx, format, change.kind, t, previous, next, change.video, change.cut);
    else next();
  }
  let scope, runningId, generation = 0;
  const decoded = new Map();
  const scoped = format => !scope || scope.has(format);
  const affects = layout => participates(layout, scene()) && scoped(layout.format);
  function reset() {
    generation++;
    streamTools.clearPresentation();
    motions.clear();
    title = undefined;
    for (const node of sounds) node.stop();
    sounds.clear();
    if (dim) { dim = 0; volume(); }
  }
  function cancel(silent = false) {
    runner?.stop();
    reset();
    change?.video?.pause();
    change = undefined;
    status(silent ? '' : 'Efectos cancelados.');
  }
  async function sound(id, wait) {
    const stamp = generation;
    const slot = soundboard.serialize().slots.find(item => item.id === id);
    const file = library.get(slot?.asset)?.file;
    if (!file) throw new Error('Selecciona un sonido disponible.');
    const { audio: context } = await audio();
    if (!decoded.has(file)) {
      if (decoded.size >= 6) decoded.delete(decoded.keys().next().value);
      const decoding = file.arrayBuffer().then(bytes => context.decodeAudioData(bytes));
      decoding.catch(() => decoded.delete(file));
      decoded.set(file, decoding);
    }
    const buffer = await decoded.get(file);
    if (stamp !== generation) return;
    const node = context.createBufferSource();
    node.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = slot.volume / 100;
    node.connect(gain);
    const stopPeak = trackPeak(gain, slot.name || 'Secuencia');
    for (const layout of active().filter(affects)) gain.connect(layout.audioOutput);
    if (soundboard.serialize().monitor) gain.connect(context.destination);
    const ended = new Promise(resolve => {
      node.onended = () => {
        sounds.delete(node);
        node.disconnect();
        stopPeak?.();
        gain.disconnect();
        resolve();
      };
    });
    sounds.add(node);
    node.start();
    if (wait) await ended;
  }

  function execute({ type, value, ms }, time) {
    if (title?.hold) title = undefined;
    switch (type) {
      case 'wait': return ms;
      case 'hold':
      case 'title':
        if (!value.trim()) throw new Error('Falta el texto de la cortinilla.');
        title = { start: time, value, ms, hold: type === 'hold' };
        return title.hold ? 0 : ms;
      case 'effect': {
        const source = sources.find(item => item.id === value);
        if (!source) throw new Error('La fuente de la secuencia no está en esta escena.');
        return animate(source, 'emphasis', active().filter(affects), time);
      }
      case 'dim':
        dim = Math.min(.9, clamp(Number(value) / 100));
        volume();
        return;
      case 'sound': return sound(value, true);
      case 'bed': return sound(value, false);
      case 'wheel':
        streamTools.present(scene(), time);
        return 600;
      case 'spin': return streamTools.spinPresentation(time, scope);
      case 'clear': {
        const wheel = streamTools.presentation;
        if (wheel) Object.assign(wheel, { exit: time, ms });
        return ms;
      }
      case 'scene':
        if (locked() || !scenes.has(value)) throw new Error('Escena no disponible.');
        reset();
        return switchScene(value, true);
      case 'reset': reset(); return;
      default: throw new Error('Acción desconocida.');
    }
  }
  function launch(cue, formats) {
    if (runner?.paused && runningId === cue.id) return $('resume-cue').click();
    if (runner || locked() || change) return status('Hay una acción en curso. Continúa o cancela primero.');
    if (!cue.steps.length) return status('Añade acciones a la secuencia.');
    scope = formats;
    if (cue.steps.some(step => step.type === 'wheel')) {
      scope = new Set(active().filter(({ format }) => scoped(format) && ordered(format).some(source =>
        source.kind === 'wheel' && source.boxes[format].visible)).map(layout => layout.format));
      if (!scope.size || cue.steps.some(step => step.type === 'scene')) {
        scope = undefined;
        return status('Usa una ruleta visible y mantén su presentación en una sola escena.');
      }
      try {
        streamTools.validateWheel(performance.now());
        streamTools.preparing(true);
      }
      catch (error) { scope = undefined; return status(error.message); }
    }
    $('stop-cue').hidden = false;
    runningId = cue.id;
    editor.running(cue.id);
    status(cue.name + ' en curso.');
    const steps = structuredClone(cue.steps);
    for (const step of steps) {
      if (step.type === 'result') {
        step.type = streamTools.delay ? 'wait' : 'pause';
        step.ms = streamTools.delay;
      }
    }
    runner = sequence(steps, execute, error => {
      runningId = runner = undefined;
      reset();
      scope = undefined;
      editor.running();
      $('stop-cue').hidden = true;
      $('resume-cue').hidden = $('resume-cue').disabled = true;
      status(error?.message ?? 'Secuencia finalizada.');
    });
    tick(performance.now());
  }
  function tick(time) {
    now = time;
    streamTools.tick(time);
    if (change?.start !== undefined && time >= change.start + change.ms) {
      change.video?.pause();
      change = undefined;
    }
    for (const [box, motion] of motions) if (time >= motion.start + motion.ms) motions.delete(box);
    const wheel = streamTools.presentation;
    if (wheel?.exit && time >= wheel.exit + wheel.ms) streamTools.clearPresentation();
    if (wheel?.spin && !wheel.reported && time >= wheel.spin.end) {
      wheel.reported = true;
      streamTools.refreshWheel();
      status('Resultado · ' + wheel.spin.options[wheel.spin.winner]);
    }

    if (!change) runner?.tick(time);
    if (runner?.paused && $('resume-cue').disabled) {
      $('resume-cue').hidden = $('resume-cue').disabled = false;
      if (wheel) streamTools.refreshWheel();
      $('resume-cue').textContent = wheel && !wheel.spin ? 'Girar ruleta' : 'Continuar';
      status('En pausa. Pulsa ' + $('resume-cue').textContent + '.');
    }
  }
  $('stop-cue').onclick = () => cancel();
  $('resume-cue').onclick = () => {
    $('resume-cue').hidden = $('resume-cue').disabled = true;
    runner?.resume(performance.now());
  };
  $('wheel-show').onclick = () => launch(newCue('Ruleta', presets['Rueda de la Fortuna']));

  function loadStinger(id) {
    if (stinger) {
      stinger.pause();
      URL.revokeObjectURL(stinger.src);
    }
    assetId = id;
    const file = library.get(id)?.file;
    stinger = undefined;
    $('stinger-name').textContent = file?.name ?? 'Selecciona un archivo';
    if (!file) return;
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.onloadedmetadata = () => {
      if (stinger !== video) return;
      if (!Number.isFinite(video.duration) || video.duration > 10 || video.duration <= 0) {
        status('El WebM debe tener una duración válida de hasta 10 segundos.');
        loadStinger();
      }
    };
    video.onerror = () => { if (stinger === video) status('No se pudo leer el WebM.'); };
    video.src = URL.createObjectURL(file);
    stinger = video;
  }
  $('stinger').onchange = async event => {
    const file = event.target.files[0];
    if (!file || change) return;
    try {
      const asset = await addMedia(file);
      library.set(asset.id, asset);
      loadStinger(asset.id);
      save();
    } catch (error) { status(error.message); }
  };
  function settings() {
    desk.style();
    $('stinger-fields').hidden = $('transition').value !== 'stinger';
    $('duration').disabled = !$('stinger-fields').hidden || $('transition').value === 'cut';
    $('duration').value = duration($('duration'));
    $('cut-point').value = Math.max(1, Math.min(99, Number($('cut-point').value)));
  }
  for (const id of ['transition', 'duration', 'cut-point']) $(id).onchange = () => { settings(); save(); };

  // The rehearsal has a dedicated canvas and never writes into a program or its audio.
  function rehearse(motion, entry, target) {
    cancelAnimationFrame(rehearsal);
    const layout = motion ? targets(selected())[0] : layouts.get($('edit-format').value);
    if (!layout) return;
    const canvas = target ?? $('rehearsal');
    const ctx = canvas.getContext('2d');
    if (!target) $('rehearsal-panel').hidden = false;
    canvas.hidden = false;
    canvas.width = layout.format === 'horizontal' ? 320 : 101;
    const start = performance.now();
    const kind = entry?.kind ?? $('transition').value;
    const video = !motion && kind === 'stinger' && stinger ? stinger.cloneNode() : null;
    if (video) { video.muted = true; video.play().catch(() => {}); }
    const ms = motion ? duration($('motion-ms')) : video && stinger.duration ? stinger.duration * 1000 : entry?.ms ?? duration($('duration'));
    const box = { x: 15, y: 25, w: 70, h: 50 };
    const image = () => ctx.drawImage(layout.canvas, 0, 0, canvas.width, canvas.height);
    const blankCrop = { left: 0, right: 0, top: 0, bottom: 0 };
    const tile = position => ctx.drawImage(layout.canvas, position.x * canvas.width / 100, position.y * 1.8,
      position.w * canvas.width / 100, position.h * 1.8);
    function frame(time) {
      const t = progress(time, start, ms);
      background(ctx);
      if (motion) withMotion(ctx, box, layout.format, { phase: 'emphasis', kind: $('motion-emphasis').value, t }, () => tile(box));
      else if (kind === 'smart') tile(interpolateBox({ ...box, crop: blankCrop }, { x: 0, y: 0, w: 100, h: 100, crop: blankCrop }, smooth(t)));
      else if (kind === 'cut') image();
      else composite(ctx, layout.format, kind, t, () => { background(ctx); titleCard(ctx, 'A', .5); }, image, video, Number($('cut-point').value) / 100);
      if (t < 1) rehearsal = requestAnimationFrame(frame);
    }
    rehearsal = requestAnimationFrame(frame);
  }
  $('test-motion').onclick = () => rehearse(true);
  $('test-transition').onclick = () => rehearse(false);
  $('test-entry').onclick = () => rehearse(false, entryFor(scene()));

  return {
    show: desk.show, refresh, tick, prepare, ready, cancel, render,
    rehearseEntry: (entry, canvas) => rehearse(false, entry, canvas),
    active: format => change?.frames.has(format) || motions.size || (runner && scoped(format)),
    visibility(source, show, formats) {
      if (source.kind === 'wheel' && !show && scope && formats.some(format => scoped(format))) cancel();
      animate(source, show ? 'in' : 'out', active().filter(layout => formats.includes(layout.format)));
    },
    gain: layout => affects(layout) ? 1 - dim : 1,
    fire(event, formats) {
      const kind = { winner: 'wheel', poll: 'poll', follower: 'followers' }[event];
      if (kind) formats = new Set(active().filter(({ format }) => ordered(format).some(source =>
        source.kind === kind && source.boxes[format].visible)).map(layout => layout.format));
      if (formats?.size !== 0) editor.fire(event, formats);
    },
    serialize: () => ({ kind: $('transition').value, ms: duration($('duration')), assetId,
      cut: Number($('cut-point').value), cues: editor.serialize() }),
    restore(data) {
      $('transition').value = Object.hasOwn(transitions, data?.kind) ? data.kind : 'cut';
      $('duration').value = data?.ms ?? 600;
      $('cut-point').value = data?.cut ?? 50;
      settings();
      loadStinger(data?.assetId);
      editor.restore(data?.cues);
    }
  };
}
