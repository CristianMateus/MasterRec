import { alertRect, movedPosition, position, setPosition } from './alert-placement.mjs';
import { currentPage, descriptionPages, drawCompactDescription, openDescription } from './alert-description.mjs';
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

export function createChallenges(save, recordEdit) {
  const list = $('wheel-options');
  const enabled = $('challenge-enabled');
  const editor = $('challenge-editor');
  const rows = $('challenge-rows');
  const pageSize = 6;
  let state, entries = [], page = 0, writing = false;
  let lastGoal, lastLabel, lastGuide;
  const delay = $('challenge-collapse');
  const expand = $('challenge-expand');
  const nextPage = $('challenge-next-page');
  const measure = new OffscreenCanvas(1, 1).getContext('2d');
  const manual = $('manual-goal');
  const form = $('manual-form');
  const scope = $('manual-scope');
  const name = $('manual-name');
  const url = $('manual-url');
  const openers = document.querySelectorAll('[data-manual-goal]');
  const formatsFor = () => ['horizontal', 'vertical'].filter(key => state.scene.outputs[key].enabled);
  for (const button of openers) button.onclick = () => {
    const formats = formatsFor();
    const previous = state.goal;
    form.reset();
    name.setCustomValidity('');
    url.setCustomValidity('');
    for (const option of scope.options) {
      option.disabled = option.value === 'both' ? formats.length < 2 : !formats.includes(option.value);
    }
    const preferred = formats.filter(key => previous?.formats.has(key));
    scope.value = preferred.length === 1 ? preferred[0] : formats.length === 2 ? 'both' : formats[0];
    if (previous) {
      name.value = previous.name.slice(0, name.maxLength);
      $('manual-description').value = previous.description.slice(0, $('manual-description').maxLength);
      $('manual-prize').value = previous.prize;
      $('manual-minutes').value = Math.floor(previous.duration / 60000);
      $('manual-seconds').value = previous.duration / 1000 % 60;
    }
    $('manual-hint').textContent = previous ?
      'Sustituye el objetivo actual y reinicia el reloj. La ronda de la ruleta se conserva.' :
      'Muestra una alerta sin girar la ruleta ni cambiar la ronda.';
    $('manual-submit').textContent = previous ? 'Reemplazar objetivo' : 'Mostrar objetivo';
    manual.showModal();
    name.select();
  };
  name.oninput = url.oninput = event => event.target.setCustomValidity('');
  $('manual-cancel').onclick = () => manual.close();
  form.onsubmit = event => {
    event.preventDefault();
    const title = name.value.trim();
    const link = url.value.trim();
    name.setCustomValidity(title ? '' : 'Escribe un objetivo.');
    url.setCustomValidity(!link || guideURL(link) ? '' : 'Usa HTTP o HTTPS sin credenciales.');
    if (!form.reportValidity() || $('manual-submit').disabled) return;
    const formats = formatsFor().filter(key => scope.value === 'both' || key === scope.value);
    if (!formats.length) return;
    const seconds = Number($('manual-minutes').value) * 60 + Number($('manual-seconds').value);
    const now = performance.now();
    state.goal = startChallenge({ name: title, seconds, description: $('manual-description').value.trim(),
      prize: $('manual-prize').value.trim() }, formats, now);
    state.goal.manual = true;
    prepareDescription(state.goal, now);
    state.guide = link ? { name: title, url: link } : null;
    manual.close();
    update(now);
  };
  let lastPage = -1;
  const format = $('alert-format'), x = $('alert-x'), y = $('alert-y');
  const phase = $('alert-phase');
  const scale = $('alert-scale');
  let sliderEdit;
  function beginEdit(key) {
    const scene = state.scene;
    const settings = scene.streamTools;
    const snapshot = () => structuredClone(settings.alertPositions?.[key]);
    const before = snapshot();
    return () => {
      if (state.scene !== scene) return;
      const after = snapshot();
      if (JSON.stringify(before) !== JSON.stringify(after)) recordEdit({ alertFormat: key, before, after });
    };
  }
  function syncPosition() {
    const point = position(state.scene.streamTools, format.value, phase.value);
    x.value = point.x;
    y.value = point.y;
    scale.value = point.scale ?? 100;
    $('alert-percent').value = scale.value + '%';
    $('alert-reset').textContent = phase.value === 'both' ? 'Restablecer posición y tamaño' : 'Usar posición y tamaño comunes';
  }
  format.onchange = phase.onchange = syncPosition;
  x.oninput = y.oninput = scale.oninput = event => {
    sliderEdit ??= beginEdit(format.value);
    const settings = state.scene.streamTools;
    const field = event.target === scale ? 'scale' : event.target === x ? 'x' : 'y';
    const point = phase.value === 'both' ? settings.alertPositions?.[format.value] : position(settings, format.value, phase.value);
    const next = { ...point, [field]: Number(event.target.value) };
    if (phase.value === 'both') {
      for (const key of ['expanded', 'compact']) {
        if (next[key]) next[key][field] = next[field];
      }
    }
    setPosition(settings, format.value, phase.value, next);
    syncPosition();
    save();
  };
  x.onchange = y.onchange = scale.onchange = () => { sliderEdit?.(); sliderEdit = null; };
  $('alert-reset').onclick = () => {
    const commit = beginEdit(format.value);
    setPosition(state.scene.streamTools, format.value, phase.value, null);
    syncPosition();
    commit();
  };

  function prepareDescription(goal, now) {
    if (goal?.prize) {
      measure.font = '700 18px system-ui';
      const detailLine = 'Premio · ' + goal.prize;
      goal.prizeLine = { detailLine, detailWidth: measure.measureText(detailLine).width, compactAt: now };
    }
    if (!goal?.description) {
      if (goal?.manual) {
        goal.pages = [[]];
        goal.detailPage = -1;
      }
      return;
    }
    const limit = goal.formats.has('vertical') ? 720 * .92 : 850;
    measure.font = '700 23px system-ui';
    const clock = goal.duration ? measure.measureText('00:00').width + 38 : 0;
    const text = goal.description.replace(/\s+/g, ' ').trim();
    measure.font = '500 18px system-ui';
    goal.detailLine = text;
    goal.detailWidth = measure.measureText(text).width;
    goal.compactAt = now;
    if (goal.detailWidth <= limit - clock - 44) {
      if (goal.manual) {
        goal.pages = [[text]];
        goal.detailPage = -1;
      }
      return;
    }
    // When expanded the timer shares the header, leaving the whole row for text.
    goal.pages = descriptionPages(text, limit - 44, goal.formats.has('horizontal') ? 4 : 6,
      line => measure.measureText(line).width);
    openDescription(goal, now, Number(delay.value));
  }

  delay.onchange = () => {
    const now = performance.now();
    state.scene.streamTools.collapseSeconds = Number(delay.value);
    const page = currentPage(state.goal, now);
    if (page >= 0) openDescription(state.goal, now, Number(delay.value), page);
    save();
    update(now);
  };
  expand.onclick = () => {
    const now = performance.now();
    if (!state.goal?.pages) return;
    openDescription(state.goal, now, Number(delay.value), currentPage(state.goal, now) < 0 ? 0 : -1);
    update(now);
  };
  nextPage.onclick = () => {
    const now = performance.now();
    const page = currentPage(state.goal, now);
    if (page < 0) return;
    openDescription(state.goal, now, Number(delay.value), (page + 1) % state.goal.pages.length);
    update(now);
  };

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
    const sample = '\uFEFFobjetivo,descripción,minutero,URL,premio\r\nSin saltar,Juega sin usar el salto,02:30,,10 mil dólares\r\nEl chat elige,Espera a que el chat decida,,,Un yate\r\n';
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
      saveDetails(imported);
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

  function saveDetails(items) {
    state.scene.streamTools.wheelDescriptions = items.map(({ name, description, url, prize }) => ({ name, description, url, prize }));
  }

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
      const field = document.createElement('label');
      field.className = 'prize-field';
      const prize = document.createElement('input');
      prize.setAttribute('aria-label', 'Premio de la opción ' + (index + 1));
      prize.placeholder = 'Opcional';
      prize.value = entries[index].prize ?? '';
      prize.onchange = () => {
        entries[index].prize = prize.value.trim();
        saveDetails(entries);
        revision++;
        save();
      };
      field.append('Premio', prize);
      row.append(field);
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
    delay.disabled = !enabled.checked;
    $('challenge-fields').disabled = !enabled.checked;
    if (!enabled.checked && !state.goal?.manual) state.goal = null;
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
    const page = currentPage(goal, now);
    if (lastGoal === goal && label === lastLabel && page === lastPage) return;
    lastPage = page;
    lastGoal = goal;
    lastLabel = label;
    $('challenge-live').hidden = !goal;
    if (!goal) return;
    $('challenge-live').dataset.formats = [...goal.formats].map(f => f === 'horizontal' ? 'Horizontal' : 'Vertical').join(' + ');
    expand.hidden = !goal.pages;
    expand.textContent = page >= 0 ? 'Contraer alerta' : 'Expandir alerta';
    nextPage.hidden = page < 0 || goal.pages.length < 2;
    if (!nextPage.hidden) nextPage.textContent = 'Siguiente · ' + (page + 1) + '/' + goal.pages.length;
    $('challenge-name').textContent = goal.name;
    $('challenge-prize').hidden = !goal.prize;
    $('challenge-prize').textContent = goal.prize ? 'Premio · ' + goal.prize : '';
    $('challenge-description').hidden = !goal.description;
    $('challenge-description').textContent = goal.description;
    $('challenge-time').textContent = label || 'Sin límite de tiempo';
    $('challenge-pause').hidden = !remaining(goal, now);
    $('challenge-pause').textContent = goal.paused === null ? 'Pausar' : 'Reanudar';
    $('challenge-reset').hidden = !goal.duration;
  }

  return {
    restorePosition(key, value) {
      setPosition(state.scene.streamTools, key, 'both', structuredClone(value));
      syncPosition();
    },
    beginDrag(key, rect, corner) {
      const { scene, goal } = state;
      if (!goal || rect.goal !== goal || rect.scene !== scene) return;
      const commit = beginEdit(key);
      return {
        move(dx, dy) {
          if (state.scene !== scene || state.goal !== goal) return;
          let point;
          if (corner) {
            const change = (dx * rect.aspect + dy) / (rect.width * rect.aspect + rect.height);
            const size = Math.round(rect.scale * (1 + corner * change));
            point = { ...rect.point, scale: Math.max(50, Math.min(200, size)) };
          } else point = movedPosition(rect, dx, dy);
          setPosition(scene.streamTools, key, rect.phase, point);
          format.value = key;
          phase.value = rect.phase;
          syncPosition();
        },
        commit
      };
    },
    activate(next) {
      sliderEdit = null;
      if (manual.open) manual.close();
      state = next;
      syncPosition();
      page = 0;
      enabled.checked = state.scene.streamTools.pinChallenge !== false;
      delay.value = String(state.scene.streamTools.collapseSeconds ?? 10);
      if (!delay.value) delay.value = '10';
      delay.disabled = !enabled.checked;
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
    lock(busy, spinning) {
      for (const opener of openers) opener.disabled = !!spinning;
      $('manual-submit').disabled = !!spinning;
      $('challenge-fields').disabled = busy || !enabled.checked;
      enabled.disabled = busy;
      importButton.disabled = busy || reading;
    },
    prepareDescription,
    prepare(spin, formats) {
      const entry = entries[spin.winner];
      spin.result = { goal: enabled.checked ? startChallenge(entry, formats, spin.end) : null,
        guide: entry.url ? { name: entry.name, url: entry.url } : null };
    },
    tick(spin, now) {
      if (spin?.result && now >= spin.end) {
        state.goal = spin.result.goal;
        prepareDescription(state.goal, spin.end);
        state.guide = spin.result.guide;
        spin.result = null;
      }
      update(now);
    }
  };
}

// Paint after the composition so the result is independent of wheel opacity and layer order.
export function drawChallenge(ctx, goal, format, now, settings) {
  if (!goal?.formats.has(format) || expired(goal, now)) return;
  const { width, height } = ctx.canvas;
  const base = Math.min(width, height) / 720;
  const label = timeLabel(goal, now);
  const page = currentPage(goal, now);
  const expanded = page >= 0;
  const phase = expanded ? 'expanded' : 'compact';
  const requested = (position(settings, format, phase).scale ?? 100) / 100;
  const natural = Math.min(width / base * .92, 850);
  // Keep expanded pages intact. Compact descriptions scroll in the available width.
  const unit = base * Math.min(requested, width * .98 / base / (expanded ? natural : 345));
  const max = Math.min(natural, width * .98 / unit);
  const lines = expanded ? goal.pages[page] : null;
  ctx.save();
  try {
    ctx.font = '700 23px system-ui';
    const clockWidth = label ? ctx.measureText(label).width + 38 : 0;
    const available = max - (expanded ? 0 : clockWidth) - 44;
    const name = fitText(ctx, goal.name.slice(0, 256), available);
    const nameWidth = ctx.measureText(name).width;
    ctx.font = '500 18px system-ui';
    const detail = !expanded && goal.detailLine;
    const w = expanded ? max : Math.min(max, Math.max(230, nameWidth + 44, (goal.detailWidth ?? 0) + 44,
      (goal.prizeLine?.detailWidth ?? 0) + 44) + clockWidth);
    const h = (expanded ? 96 + Math.max(0, lines.length - 1) * 23 : detail ? 96 : 72) + (goal.prizeLine ? 26 : 0);
    const rect = alertRect(settings, format, phase, w * unit / width, h * unit / height);
    rect.scale = unit / base * 100;
    rect.aspect = width / height;
    ctx.translate((rect.left + rect.width / 2) * width, rect.top * height);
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
    const counter = expanded && goal.pages.length > 1 ? '   ·   ' + (page + 1) + '/' + goal.pages.length : '';
    ctx.fillText((goal.surprise ? '⚡ MODO SORPRESA' : goal.manual ? 'OBJETIVO DEL DIRECTO' : 'RULETA RUSA · DESAFÍO') + counter, 20, 19);
    ctx.font = '700 23px system-ui';
    ctx.fillStyle = '#fff';
    if (expanded && !lines.length) ctx.font = '700 32px system-ui';
    ctx.fillText(name, 20, expanded && !lines.length ? 59 : 46, available);
    if (expanded || detail) {
      ctx.font = '500 18px system-ui';
      ctx.fillStyle = '#c4dfd5';
      if (expanded) lines.forEach((line, index) => ctx.fillText(line, 20, 74 + 23 * index));
      else drawCompactDescription(ctx, goal, now, available);
      ctx.font = '700 23px system-ui';
    }
    if (goal.prizeLine) {
      ctx.save();
      ctx.translate(0, h - 96);
      ctx.fillStyle = '#ffd28b';
      ctx.font = '700 18px system-ui';
      drawCompactDescription(ctx, goal.prizeLine, now, available);
      ctx.restore();
    }
    if (label) {
      if (!expanded) {
        ctx.fillStyle = '#36544c';
        ctx.fillRect(w - clockWidth, 14, 1.5, h - 28);
      } else ctx.font = '700 18px system-ui';
      ctx.textAlign = expanded ? 'right' : 'center';
      ctx.fillStyle = remaining(goal, now) <= 10 ? '#ffd28b' : '#94f0cd';
      ctx.fillText(label, expanded ? w - 20 : w - clockWidth / 2, expanded ? 19 : h / 2);
    }
    return rect;
  } finally { ctx.restore(); }
}
