import { createChallenges, drawChallenge } from './challenges.mjs';
import { createSurprise, drawSurprise } from './surprise.mjs';
import { fitText } from './chat-widget.mjs';
import { acceptVote, createPoll, createSpin, drawTicket, wheelPool, readOptions, wheelSectors, wheelOpacity, spinAngle } from './stream-tools-state.mjs';

const colors = ['#82e4bb', '#f4b96d', '#a8baff', '#f88bb1', '#d5dd78'];
const labels = { poll: 'Encuesta por chat', wheel: 'Ruleta' };
export const isStreamTool = kind => Object.hasOwn(labels, kind);
export const streamToolLabel = kind => labels[kind];

export function createStreamTools({ save, recordEdit, configureChat, fire, sound }) {
  const panel = document.querySelector('#stream-tools');
  const question = panel.querySelector('#poll-question');
  const pollOptions = panel.querySelector('#poll-options');
  const wheelOptions = document.querySelector('#wheel-options');
  const pollButton = panel.querySelector('#poll-toggle');
  const pollClear = panel.querySelector('#poll-clear');
  const wheelButton = document.querySelector('#wheel-spin');
  const pollStatus = panel.querySelector('#poll-status');
  const wheelStatus = document.querySelector('#wheel-status');
  const challenges = createChallenges(save, recordEdit);
  const surprise = createSurprise(save, challenges.prepareDescription);
  const states = new WeakMap();
  let wheelFormats = [];
  let active;
  let presentation;

  function validateWheel(now) {
    if (options.length < 2) throw new Error('Abre Ruleta y escribe al menos dos opciones.');
    if (active.spin?.end > now) throw new Error('Hay un giro en curso.');
    return options;
  }

  function present(scene, now) {
    const options = validateWheel(now);
    if (active.spin) active.spin.hidden = true;
    preparing = false;
    presentation = { scene, options, graphic, start: now };
    refreshWheel();
  }

  function spinPresentation(now, scope) {
    if (!presentation || presentation.spin) throw new Error('Presenta la ruleta antes de girarla.');
    presentation.spin = startSpin(now, wheelFormats.filter(format => !scope || scope.has(format)));
    refreshWheel();
    return presentation.spin.end - now;
  }

  function confetti() {
    return Array.from({ length: 34 }, (_, index) => ({
      color: colors[index % colors.length],
      x: (Math.random() - .5) * 380,
      speed: 190 + Math.random() * 340,
      rotation: (Math.random() - .5) * 12
    }));
  }

  function refreshPoll() {
    const { poll } = active;
    pollButton.disabled = false;
    question.disabled = pollOptions.disabled = Boolean(poll?.open);
    pollButton.textContent = poll?.open ? 'Cerrar votación' : 'Abrir votación';
    pollClear.disabled = !poll;
    pollStatus.textContent = poll ? (poll.open ? 'Abierta' : 'Cerrada') + ' · ' + poll.voters.size + ' votos' : 'Sin votación activa.';
  }

  const delay = document.querySelector('#wheel-delay');
  const quickDelay = document.querySelector('#quick-wheel-delay');
  quickDelay.replaceChildren(...Array.from(delay.options, option => option.cloneNode(true)));
  quickDelay.onchange = () => {
    delay.value = quickDelay.value;
    delay.onchange();
  };
  const hide = document.querySelector('#wheel-hide');
  const intro = document.querySelector('#wheel-show');
  const preview = document.querySelector('#wheel-preview').getContext('2d');
  let hasWheel = false;
  let preparing = false;
  let options = [];
  let graphic;
  let clock = performance.now();

  const noRepeat = document.querySelector('#wheel-no-repeat');
  const resetRound = document.querySelector('#wheel-reset-round');
  const progress = document.querySelector('#wheel-round');
  let pool = new Map();

  function refreshRound() {
    const round = active.scene.streamTools.wheelRound;
    const used = round?.used?.filter(key => pool.has(key)).length ?? 0;
    resetRound.hidden = !noRepeat.checked || !used;
    progress.textContent = !noRepeat.checked ? 'Cada línea participa en todos los giros.' :
      !pool.size ? 'La ronda comenzará con el primer giro.' :
      used === pool.size ? 'Ronda completa. El próximo giro empieza otra.' :
      (pool.size - used) + ' de ' + pool.size + ' objetivos pendientes';
  }

  noRepeat.onchange = () => {
    active.scene.streamTools.noRepeat = noRepeat.checked;
    refreshRound();
    save();
  };
  resetRound.onclick = () => {
    delete active.scene.streamTools.wheelRound;
    refreshRound();
    save();
  };

  function startSpin(now, formats, from = 0) {
    const settings = active.scene.streamTools;
    const winner = noRepeat.checked ? drawTicket(pool, settings.wheelRound ??= {}) : undefined;
    const spin = createSpin(options, now, from, Math.random, winner);
    spin.formats = new Set(formats);
    spin.confetti = confetti();
    challenges.prepare(spin, formats);
    void sound.play(formats);
    save();
    return spin;
  }

  function updateList() {
    options = challenges.read();
    pool = wheelPool(options);
    document.querySelector('#wheel-count').textContent = options.length + (options.length === 1 ? ' opción' : ' opciones');
    document.querySelector('#wheel-hint').textContent = options.length < 2 ? 'Añade al menos dos opciones para girar.' :
      options.length <= 16 ? 'Vista privada. Puedes girar directamente o presentar la ruleta y esperar tu señal.' :
      'Los números indican la posición en la lista. Todas las opciones participan y el resultado muestra el nombre.';
    graphic = paintWheel(options.length > 1 ? options : ['A', 'B', 'C', 'D', 'E']);
    preview.clearRect(0, 0, 480, 480);
    preview.drawImage(graphic, 0, 0);
  }

  function wheelScope(formats, exists) {
    wheelFormats = formats;
    hasWheel = formats.length > 0;
    const add = document.querySelector('#wheel-add');
    add.hidden = hasWheel;
    add.textContent = exists ? 'Mostrar ruleta en esta escena' : '+ Añadir ruleta a la escena';
    document.querySelector('#wheel-scope').textContent = hasWheel ?
      'Se verá en ' + formats.join(' y ') : 'La ruleta aún no está visible';
    if (active) refreshWheel();
  }

  function refreshWheel() {
    const spin = presentation?.spin ?? active.spin;
    const spinning = spin && performance.now() < spin.end;
    const ready = options.length >= 2 && hasWheel && !preparing;
    wheelOptions.disabled = delay.disabled = Boolean(spinning || presentation || preparing);
    quickDelay.value = delay.value;
    quickDelay.disabled = delay.disabled;
    document.querySelector('#quick-wheel-time').hidden = !hasWheel;
    challenges.lock(wheelOptions.disabled, spinning);
    noRepeat.disabled = resetRound.disabled = wheelOptions.disabled;
    refreshRound();
    intro.disabled = !ready || Boolean(spinning || presentation);
    wheelButton.disabled = presentation ? Boolean(presentation.spin) || document.querySelector('#resume-cue').disabled :
      !ready || Boolean(spinning);
    hide.hidden = !presentation && !wheelOpacity(active.spin, performance.now());
    if (preparing && !presentation) wheelStatus.textContent = 'Preparando la presentación…';
    else if (presentation && !presentation.spin) {
      wheelStatus.textContent = wheelButton.disabled ? 'Presentando…' : 'Todo listo. Pulsa Girar ahora.';
    } else if (spinning) wheelStatus.textContent = 'Girando…';
    else if (spin) wheelStatus.textContent = 'Resultado · ' + spin.options[spin.winner] +
      (hide.hidden ? ' · Ruleta oculta' : '');
    else wheelStatus.textContent = ready ? 'Lista para girar.' : '';
  }

  delay.onchange = () => {
    active.scene.streamTools.wheelDelay = delay.value;
    if (active.spin && wheelOpacity(active.spin, performance.now())) active.spin.delay = Number(delay.value) * 1000;
    refreshWheel();
    save();
  };
  hide.onclick = () => {
    sound.stop();
    if (presentation) document.querySelector('#stop-cue').click();
    if (active.spin) active.spin.hidden = true;
    refreshWheel();
  };

  panel.querySelector('#tools-chat').addEventListener('click', configureChat);
  pollButton.addEventListener('click', () => {
    if (active.poll?.open) {
      active.poll.open = false;
      fire('poll');
    }
    else {
      const options = readOptions(pollOptions.value);
      if (!question.value.trim() || options.length < 2 || options.length > 6) {
        pollStatus.textContent = 'Escribe una pregunta y entre 2 y 6 opciones.';
        return;
      }
      active.poll = createPoll(question.value.trim(), options);
    }
    active.pollGraphic = undefined;
    refreshPoll();
  });
  pollClear.addEventListener('click', () => {
    active.poll = active.pollGraphic = undefined;
    refreshPoll();
  });

  wheelButton.addEventListener('click', () => {
    if (presentation) return document.querySelector('#resume-cue').click();
    if (options.length < 2 || !hasWheel) return;
    const state = active;
    const now = performance.now();
    state.spin = startSpin(now, wheelFormats, state.spin?.to % (2 * Math.PI) || 0);
    state.spin.delay = Number(delay.value) * 1000;
    state.wheelGraphic = graphic;
    refreshWheel();
  });
  // A long paste through Chromium's editing pipeline can stall the live canvases.
  // Replace the selection in one operation and reuse the normal input handler.
  wheelOptions.addEventListener('paste', event => {
    const text = event.clipboardData?.getData('text/plain');
    if (!text || text.length < 1024 || wheelOptions.disabled) return;
    event.preventDefault();
    wheelOptions.setRangeText(text.replace(/\r\n?/g, '\n'), wheelOptions.selectionStart, wheelOptions.selectionEnd, 'end');
    wheelOptions.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const fields = [question, pollOptions, wheelOptions];
  for (const field of fields) field.addEventListener('input', () => {
    active.scene.streamTools[field.name] = field.value;
    if (field === wheelOptions) {
      active.spin = active.wheelGraphic = undefined;
      updateList();
      refreshWheel();
    }
    save();
  });

  return {
    validateWheel, present, spinPresentation, wheelScope,
    preparing(value) {
      preparing = value;
      refreshWheel();
    },
    get delay() { return Number(delay.value) * 1000; },
    get clock() { return clock; },
    tick(now) {
      clock = now;
      challenges.tick(presentation ? presentation.spin : active?.spin, now);
      const spin = active?.spin;
      surprise.tick(now, !!(presentation || preparing || spin?.end > now || document.getElementById('manual-goal').open));
      if (!spin || spin.hidden || presentation) return;
      if (!spin.reported && now >= spin.end) {
        spin.reported = true;
        refreshWheel();
        fire('winner');
      }
      if (!wheelOpacity(spin, now)) {
        spin.hidden = true;
        refreshWheel();
      }
    },
    beginAlertDrag: challenges.beginDrag,
    restoreAlertPosition: challenges.restorePosition,
    drawGoal(scene, context, format) {
      const state = states.get(scene);
      const spin = presentation?.scene === scene ? presentation.spin : state?.spin;
      if (spin?.formats.has(format) && clock < spin.end) return;
      const goal = state?.goal;
      const rect = drawChallenge(context, goal, format, clock, scene.streamTools);
      if (state && !presentation) drawSurprise(context, state, format, clock, rect);
      if (rect) return Object.assign(rect, { goal, scene });
    },
    get presentation() { return presentation; },
    clearPresentation() {
      if (!presentation && !preparing) return;
      if (presentation?.spin) sound.stop();
      preparing = false;
      presentation = undefined;
      refreshWheel();
    },
    drawPresentation(ctx, box, now) {
      const { width, height } = ctx.canvas;
      drawWheel(ctx, presentation.graphic, presentation.spin, box.x * width / 100, box.y * height / 100,
        box.w * width / 100, box.h * height / 100, now);
    },
    refreshWheel,
    open() { panel.open = true; panel.scrollIntoView({ block: 'nearest' }); },
    vote(item) {
      if (acceptVote(active?.poll, item)) {
        active.pollGraphic = undefined;
        refreshPoll();
      }
    },
    activate(scene) {
      scene.streamTools ??= {};
      if (!states.has(scene)) states.set(scene, { scene });
      if (active) active.pollGraphic = undefined;
      active = states.get(scene);
      challenges.activate(active);
      surprise.activate(active);
      noRepeat.checked = scene.streamTools.noRepeat !== false;
      sound.configure(scene.streamTools);
      active.pollGraphic = undefined;
      for (const field of fields) field.value = scene.streamTools[field.name] ?? '';
      delay.value = scene.streamTools.wheelDelay ?? '5';
      if (!delay.value) delay.value = '5';
      updateList();
      refreshPoll();
      refreshWheel();
    },
    draw(scene, kind, context, x, y, w, h) {
      const state = states.get(scene);
      if (!state || w <= 0 || h <= 0) return;
      if (kind === 'poll') {
        if (!state.poll) return;
        state.pollGraphic ??= paintPoll(state.poll, state !== active);
        drawCentered(context, state.pollGraphic, x, y, w, h);
        return;
      }
      const opacity = wheelOpacity(state.spin, clock);
      if (!opacity) return;
      state.wheelGraphic ??= paintWheel(state.spin.options);
      context.save();
      context.globalAlpha *= opacity;
      drawWheel(context, state.wheelGraphic, state.spin, x, y, w, h, clock);
      context.restore();
    }
  };
}

function drawCentered(context, canvas, x, y, w, h) {
  const scale = Math.min(w / canvas.width, h / canvas.height);
  context.drawImage(canvas, x + (w - canvas.width * scale) / 2, y + (h - canvas.height * scale) / 2,
    canvas.width * scale, canvas.height * scale);
}

function paintPoll(poll, paused) {
  const canvas = new OffscreenCanvas(640, 130 + 64 * poll.options.length);
  const context = canvas.getContext('2d');
  context.beginPath();
  context.roundRect(0, 0, canvas.width, canvas.height, 22);
  context.fillStyle = '#131b1af5';
  context.fill();
  context.textBaseline = 'middle';
  context.fillStyle = '#82e4bb';
  context.font = '700 20px system-ui';
  const title = paused ? 'ENCUESTA EN PAUSA' : 'ENCUESTA · VOTA EN EL CHAT';
  context.fillText(poll.open ? title : 'RESULTADO DE LA ENCUESTA', 28, 34);
  context.fillStyle = '#fff';
  context.font = '700 31px system-ui';
  context.fillText(fitText(context, poll.question, 584), 28, 78);
  const total = poll.voters.size;
  const max = Math.max(...poll.counts);
  for (const [index, option] of poll.options.entries()) {
    const top = 111 + index * 64;
    const ratio = total ? poll.counts[index] / total : 0;
    context.fillStyle = '#26332f';
    context.fillRect(28, top + 39, 584, 8);
    context.fillStyle = colors[index % colors.length];
    context.fillRect(28, top + 39, 584 * ratio, 8);
    context.fillStyle = '#fff';
    context.font = '600 23px system-ui';
    const mark = !poll.open && max > 0 && poll.counts[index] === max ? ' ✓' : '';
    context.fillText(fitText(context, `${index + 1}. ${option}${mark}`, 477), 28, top + 19);
    context.textAlign = 'right';
    context.fillText(`${Math.round(100 * ratio)}%`, 612, top + 19);
    context.textAlign = 'left';
  }
  return canvas;
}

function paintWheel(options) {
  const canvas = new OffscreenCanvas(480, 480);
  const context = canvas.getContext('2d');
  const sectors = wheelSectors(options);
  context.translate(240, 240);
  context.font = '700 ' + (sectors.length > 36 ? 14 : sectors.length > 20 ? 17 : 21) + 'px system-ui';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const [index, sector] of sectors.entries()) {
    const start = sector.start * 2 * Math.PI - Math.PI / 2;
    const end = sector.end * 2 * Math.PI - Math.PI / 2;
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, 229, start, end);
    context.closePath();
    context.fillStyle = colors[index % colors.length];
    context.fill();
    context.strokeStyle = '#142823';
    context.lineWidth = 2;
    context.stroke();
    context.save();
    context.rotate((start + end) / 2);
    context.fillStyle = '#13201d';
    context.fillText(fitText(context, sector.text, 135), sectors.length > 36 ? 188 : 149, 0);
    context.restore();
  }
  context.beginPath();
  context.arc(0, 0, 43, 0, 2 * Math.PI);
  context.fillStyle = '#142823';
  context.fill();
  context.fillStyle = '#fff';
  context.font = '700 24px system-ui';
  context.fillText(String(options.length), 0, 0, 72);
  return canvas;
}

function drawWheel(context, graphic, spin, x, y, w, h, now = performance.now()) {
  const scale = Math.min(w / 480, h / 550);
  context.save();
  context.beginPath();
  context.rect(x, y, w, h);
  context.clip();
  context.translate(x + w / 2, y + (h - 550 * scale) / 2);
  context.scale(scale, scale);
  context.save();
  context.translate(0, 240);
  context.rotate(spin ? spinAngle(spin, now) : 0);
  context.drawImage(graphic, -240, -240);
  context.restore();
  context.beginPath();
  context.moveTo(-16, 2);
  context.lineTo(16, 2);
  context.lineTo(0, 33);
  context.closePath();
  context.fillStyle = '#fff';
  context.fill();
  context.fillStyle = '#131b1a';
  context.fillRect(-232, 480, 464, 62);
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = '700 29px system-ui';
  if (spin && now >= spin.end && !spin.caption) {
    const number = spin.options.length > 16 ? (spin.winner + 1) + ' · ' : '';
    spin.caption = fitText(context, number + spin.options[spin.winner], 420);
  }
  context.fillText(!spin ? '¡Todo listo!' : now < spin.end ? 'Girando…' : spin.caption, 0, 511);
  if (spin) drawCelebration(context, spin, (now - spin.end) / 1000);
  context.restore();
}

function drawCelebration(context, spin, elapsed) {
  if (elapsed < 0 || elapsed >= 1.8) return;
  context.save();
  context.globalAlpha *= Math.min(1, (1.8 - elapsed) * 2);
  for (const particle of spin.confetti) {
    context.save();
    context.translate(particle.x * elapsed, 174 - particle.speed * elapsed + 355 * elapsed ** 2);
    context.rotate(particle.rotation * elapsed);
    context.fillStyle = particle.color;
    context.fillRect(-4, -7, 8, 14);
    context.restore();
  }
  context.restore();
}
