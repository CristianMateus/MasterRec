import { fitText } from './chat-widget.mjs';
import { acceptVote, createPoll, createSpin, readOptions, spinAngle } from './stream-tools-state.mjs';

const colors = ['#82e4bb', '#f4b96d', '#a8baff', '#f88bb1', '#d5dd78'];
const labels = { poll: 'Encuesta por chat', wheel: 'Ruleta' };
export const isStreamTool = kind => Object.hasOwn(labels, kind);
export const streamToolLabel = kind => labels[kind];

export function createStreamTools({ save, configureChat, fire }) {
  const panel = document.querySelector('#stream-tools');
  const question = panel.querySelector('#poll-question');
  const pollOptions = panel.querySelector('#poll-options');
  const wheelOptions = panel.querySelector('#wheel-options');
  const pollButton = panel.querySelector('#poll-toggle');
  const pollClear = panel.querySelector('#poll-clear');
  const wheelButton = panel.querySelector('#wheel-spin');
  const pollStatus = panel.querySelector('#poll-status');
  const wheelStatus = panel.querySelector('#wheel-status');
  const states = new WeakMap();
  let active;
  let presentation;

  function validateWheel(now) {
    const options = readOptions(wheelOptions.value);
    if (options.length < 2 || options.length > 10) throw new Error('Escribe de 2 a 10 opciones en Stream Tools.');
    if (active.spin?.end > now) throw new Error('Hay un giro en curso.');
    return options;
  }

  function present(scene, now) {
    const options = validateWheel(now);
    presentation = { scene, options, graphic: paintWheel(options), start: now };
    refreshWheel();
  }

  function spinPresentation(now) {
    if (!presentation || presentation.spin) throw new Error('Presenta la ruleta antes de girarla.');
    presentation.spin = createSpin(presentation.options, now);
    presentation.spin.confetti = confetti();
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

  function refreshWheel() {
    if (presentation) {
      const { spin } = presentation;
      wheelOptions.disabled = true;
      wheelButton.disabled = Boolean(spin);
      wheelStatus.textContent = !spin ? 'Preparada para girar.' : performance.now() < spin.end ? 'Girando…' : 'Resultado · ' + spin.options[spin.winner];
      return;
    }
    const { spin } = active;
    const spinning = Boolean(spin && performance.now() < spin.end);
    wheelButton.disabled = wheelOptions.disabled = spinning;
    wheelStatus.textContent = spinning ? 'Girando…' : spin ? 'Resultado · ' + spin.options[spin.winner] : 'Lista para girar.';
  }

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
    const options = readOptions(wheelOptions.value);
    if (options.length < 2 || options.length > 10) {
      wheelStatus.textContent = 'Escribe entre 2 y 10 opciones para girar.';
      return;
    }
    const state = active;
    const now = performance.now();
    state.spin = createSpin(options, now, state.spin?.to % (2 * Math.PI) || 0);
    state.spin.confetti = confetti();
    state.wheelGraphic = undefined;
    refreshWheel();
    const spin = state.spin;
    setTimeout(() => {
      if (active !== state || state.spin !== spin) return;
      refreshWheel();
      fire('winner');
    }, spin.end - now + 1);
  });
  const fields = [question, pollOptions, wheelOptions];
  for (const field of fields) field.addEventListener('input', () => {
    active.scene.streamTools[field.name] = field.value;
    if (field === wheelOptions) {
      active.spin = active.wheelGraphic = undefined;
      refreshWheel();
    }
    save();
  });

  return {
    validateWheel, present, spinPresentation,
    get presentation() { return presentation; },
    clearPresentation() {
      if (!presentation) return;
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
      active.pollGraphic = undefined;
      for (const field of fields) field.value = scene.streamTools[field.name] ?? '';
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
      if (!state.spin) return;
      state.wheelGraphic ??= paintWheel(state.spin.options);
      drawWheel(context, state.wheelGraphic, state.spin, x, y, w, h);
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
  const segment = 2 * Math.PI / options.length;
  context.translate(240, 240);
  context.font = '700 21px system-ui';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const [index, option] of options.entries()) {
    const start = index * segment - Math.PI / 2;
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, 229, start, start + segment);
    context.closePath();
    context.fillStyle = colors[index % colors.length];
    context.fill();
    context.save();
    context.rotate(start + segment / 2);
    context.fillStyle = '#13201d';
    context.fillText(fitText(context, option, 121), 152, 0);
    context.restore();
  }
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
  context.fillText(!spin ? '¡Todo listo!' : now < spin.end ? 'Girando…' : fitText(context, spin.options[spin.winner], 420), 0, 511);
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
