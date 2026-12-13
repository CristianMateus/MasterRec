import { expired, formatTime, parseChallenges, remaining, startChallenge, togglePause } from './stream-tools-state.mjs';
import { attachDescriptions, guideURL, optionLine, readWheelFile } from './wheel-csv.mjs';
import { fitText } from './chat-widget.mjs';

const $ = id => document.getElementById(id);

function timeLabel(goal, now) {
  const seconds = remaining(goal, now);
  if (seconds === null) return '';
  if (!seconds) return 'Tiempo cumplido';
  return (goal.paused === null ? '' : 'Pausa · ') + formatTime(seconds);
}

export function createChallenges(save) {
  const list = $('wheel-options');
  const enabled = $('challenge-enabled');
  const editor = $('challenge-editor');
  const rows = $('challenge-rows');
  const pageSize = 6;
  let state, entries = [], page = 0, writing = false;
  let lastGoal, lastLabel, lastGuide;

  function renderGuide(guide) {
    if (lastGuide === guide) return;
    lastGuide = guide;
    const url = guideURL(guide?.url);
    for (const anchor of document.querySelectorAll('[data-guide]')) {
      anchor.hidden = !url;
      anchor.removeAttribute('href');
      anchor.title = '';
      anchor.dataset.name = guide?.name ?? '';
      anchor.textContent = '';
      if (!url) continue;
      anchor.href = url.href;
      anchor.title = guide.name + ' · ' + url.href;
      anchor.textContent = 'Abrir guía ↗ · ' + url.hostname;
    }
  }

  const csv = $('wheel-file');
  const importButton = $('wheel-import');
  const message = $('wheel-import-status');
  let revision = 0;
  let reading = false;

  $('wheel-template').onclick = () => {
    const link = document.createElement('a');
    const sample = '\uFEFFobjetivo,descripción,minutero,URL\r\nSin saltar,Juega sin usar el salto,02:30,\r\nEl chat elige,Espera a que el chat decida,,\r\n';
    link.href = URL.createObjectURL(new Blob([sample], { type: 'text/csv;charset=utf-8' }));
    link.download = 'desafios-ruleta.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  importButton.onclick = () => csv.click();
  csv.onchange = async () => {
    const file = csv.files[0];
    csv.value = '';
    if (!file || reading || list.disabled || !state) return;
    const request = revision;
    const target = state;
    reading = importButton.disabled = true;
    message.textContent = 'Leyendo el archivo…';
    try {
      const imported = await readWheelFile(file);
      if (target !== state) return;
      if (revision !== request || list.disabled) {
        message.textContent = 'La ruleta cambió. Vuelve a importar cuando esté disponible.';
        return;
      }
      const text = imported.map(optionLine).join('\n');
      delete state.scene.streamTools.wheelRound;
      state.scene.streamTools.wheelDescriptions = imported.map(({ name, description, url }) => ({ name, description, url }));
      list.value = text;
      list.dispatchEvent(new Event('input', { bubbles: true }));
      message.textContent = 'Lista reemplazada · ' + imported.length + ' opciones de ' + file.name;
    } catch (error) {
      if (target === state) message.textContent = error.message + ' Se conservó la lista anterior.';
    } finally {
      reading = false;
      importButton.disabled = list.disabled;
    }
  };

  function editTime(index, seconds) {
    const lines = list.value.split('\n');
    let option = -1;
    const line = lines.findIndex(text => text.trim() && ++option === index);
    if (line < 0) return;
    lines[line] = optionLine({ name: entries[index].name, seconds });
    list.value = lines.join('\n');
    writing = true;
    try { list.dispatchEvent(new Event('input', { bubbles: true })); }
    finally { writing = false; }
  }

  function renderPage() {
    if (!editor.open) return;
    const start = page * pageSize;
    rows.replaceChildren(...entries.slice(start, start + pageSize).map(({ name, seconds, description }, offset) => {
      const index = start + offset;
      const row = document.createElement('div');
      row.className = 'challenge-row';
      const label = document.createElement('span');
      label.textContent = (index + 1) + '. ' + name;
      label.title = name;
      if (description) {
        const details = document.createElement('small');
        details.textContent = description;
        label.append(details);
        label.title += '\n' + description;
      }
      function number(unit, value, max) {
        const input = document.createElement('input');
        Object.assign(input, { type: 'number', min: 0, max, step: 1, value });
        input.setAttribute('aria-label', unit + ' de la opción ' + (index + 1));
        input.onchange = () => {
          input.value = Math.min(max, Math.max(0, Math.floor(Number(input.value))));
          editTime(index, Number(minutes.value) * 60 + Number(secs.value));
        };
        return input;
      }
      const minutes = number('Minutos', Math.floor(seconds / 60), 9999);
      const secs = number('Segundos', seconds % 60, 59);
      row.append(label, minutes, 'min', secs, 's');
      return row;
    }));
    $('challenge-page').textContent = entries.length ? (start + 1) + '–' + Math.min(entries.length, start + pageSize) +
      ' de ' + entries.length : 'Escribe las opciones arriba.';
    $('challenge-prev').disabled = !page;
    $('challenge-next').disabled = start + pageSize >= entries.length;
  }

  editor.ontoggle = renderPage;
  $('challenge-prev').onclick = () => { page--; renderPage(); };
  $('challenge-next').onclick = () => { page++; renderPage(); };
  enabled.onchange = () => {
    state.scene.streamTools.pinChallenge = enabled.checked;
    $('challenge-fields').disabled = !enabled.checked;
    if (!enabled.checked) state.goal = null;
    save();
    update(performance.now());
  };
  $('challenge-clear').onclick = () => {
    state.goal = state.guide = null;
    update(performance.now());
  };
  $('challenge-pause').onclick = () => {
    if (state.goal) togglePause(state.goal, performance.now());
    update(performance.now());
  };
  $('challenge-reset').onclick = () => {
    const goal = state.goal;
    if (!goal?.duration) return;
    goal.end = performance.now() + goal.duration;
    goal.paused = null;
    update(performance.now());
  };

  function update(now) {
    if (!state) return;
    if (state.goal && expired(state.goal, now)) state.goal = null;
    renderGuide(state.guide);
    const goal = state.goal;
    const label = goal ? timeLabel(goal, now) : '';
    if (lastGoal === goal && label === lastLabel) return;
    lastGoal = goal;
    lastLabel = label;
    $('challenge-live').hidden = !goal;
    if (!goal) return;
    $('challenge-name').textContent = goal.name;
    $('challenge-description').hidden = !goal.description;
    $('challenge-description').textContent = goal.description;
    $('challenge-time').textContent = label || 'Sin límite de tiempo';
    $('challenge-pause').hidden = !remaining(goal, now);
    $('challenge-pause').textContent = goal.paused === null ? 'Pausar' : 'Reanudar';
    $('challenge-reset').hidden = !goal.duration;
  }

  return {
    activate(next) {
      state = next;
      page = 0;
      enabled.checked = state.scene.streamTools.pinChallenge !== false;
      update(performance.now());
    },
    read() {
      revision++;
      message.textContent = '';
      entries = parseChallenges(list.value);
      attachDescriptions(entries, state.scene.streamTools.wheelDescriptions);
      if (!writing) { page = 0; renderPage(); }
      return entries.map(entry => entry.name);
    },
    lock(busy) {
      $('challenge-fields').disabled = busy || !enabled.checked;
      enabled.disabled = busy;
      importButton.disabled = busy || reading;
    },
    prepare(spin, formats) {
      const entry = entries[spin.winner];
      spin.result = { goal: enabled.checked ? startChallenge(entry, formats, spin.end) : null,
        guide: entry.url ? { name: entry.name, url: entry.url } : null };
    },
    tick(spin, now) {
      if (spin?.result && now >= spin.end) {
        state.goal = spin.result.goal;
        state.guide = spin.result.guide;
        spin.result = null;
      }
      update(now);
    }
  };
}

// Paint after the composition so the result is independent of wheel opacity and layer order.
export function drawChallenge(ctx, goal, format, now) {
  if (!goal?.formats.has(format) || expired(goal, now)) return;
  const { width, height } = ctx.canvas;
  const unit = Math.min(width, height) / 720;
  const max = Math.min(width / unit * .92, 850);
  const label = timeLabel(goal, now);
  ctx.save();
  try {
    ctx.font = '700 23px system-ui';
    const clockWidth = label ? ctx.measureText(label).width + 38 : 0;
    const available = max - clockWidth - 44;
    const name = fitText(ctx, goal.name.slice(0, 256), available);
    const nameWidth = ctx.measureText(name).width;
    ctx.font = '500 18px system-ui';
    const detail = goal.description ? fitText(ctx, goal.description.slice(0, 256).replace(/\s+/g, ' '), available) : '';
    const w = Math.min(max, Math.max(230, nameWidth + 44, ctx.measureText(detail).width + 44) + clockWidth);
    const h = detail ? 96 : 72;
    const margin = height * .035;
    const y = format === 'vertical' ? height - margin - h * unit : margin;
    ctx.translate(width / 2, y);
    ctx.scale(unit, unit);
    ctx.translate(-w / 2, 0);
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 15);
    ctx.fillStyle = 'rgba(10, 26, 25, .95)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#69d8b1';
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94f0cd';
    ctx.font = '800 14px system-ui';
    ctx.fillText('RULETA RUSA · DESAFÍO', 20, 19);
    ctx.font = '700 23px system-ui';
    ctx.fillStyle = '#fff';
    ctx.fillText(name, 20, 46);
    if (detail) {
      ctx.font = '500 18px system-ui';
      ctx.fillStyle = '#c4dfd5';
      ctx.fillText(detail, 20, 74);
      ctx.font = '700 23px system-ui';
    }
    if (label) {
      ctx.fillStyle = '#36544c';
      ctx.fillRect(w - clockWidth, 14, 1.5, h - 28);
      ctx.textAlign = 'center';
      ctx.fillStyle = remaining(goal, now) <= 10 ? '#ffd28b' : '#94f0cd';
      ctx.fillText(label, w - clockWidth / 2, h / 2);
    }
  } finally { ctx.restore(); }
}
