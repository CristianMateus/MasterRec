import { transitions } from './motion.mjs';
import { safeBase, recordingName } from './recording-name.mjs';

export function resolveEntry(global, scene, step) {
  const selected = step?.kind === 'global' ? global
    : Object.hasOwn(transitions, step?.kind) ? step
    : Object.hasOwn(transitions, scene?.kind) ? scene : global;
  return { kind: selected.kind, ms: Math.min(5000, Math.max(100, Number(selected.ms) || 600)) };
}

export function seconds(value) {
  const match = /^(\d{1,4})(?::([0-5]\d))?$/.exec(value.trim());
  if (!match) return null;
  const total = Number(match[1]) * 60 + Number(match[2] || 0);
  return total > 0 && total <= 86400 ? total : null;
}

export const clock = n => [Math.floor(n / 60), n % 60].map(i => String(i).padStart(2, '0')).join(':');
const total = steps => steps.reduce((sum, item) => sum + item.time, 0);
const id = () => crypto.randomUUID();
const segment = (name, time = 120) => ({ id: id(), name, time, warning: Math.min(30, Math.floor(time / 5)),
  priority: 'Normal', script: '', scene: '', entry: { kind: 'episode', ms: 600 } });

export function segmentEntry(episode, item) {
  return !item.entry || item.entry.kind === 'episode' ? episode.entry ?? {kind:'scene'} : item.entry;
}

export function createEpisodes({ scenes, currentScene, switchScene, save, request, locked, widgets = [], onTake, introFor, previewIntro, rehearse }) {
  const $ = key => document.getElementById(key);
  const el = key => $('ep-' + key);
  let list = [], book, step, run, busy = false;

  function entryControls(prefix, target, inherit) {
    const kind = $(prefix + '-kind'), ms = $(prefix + '-ms');
    if (prefix === 'ep') kind.add(new Option('Usar transición del episodio', 'episode'));
    if (inherit) kind.add(new Option('Usar transición de la escena', 'scene'));
    kind.add(new Option(prefix === 'entry' ? 'Usar global' : 'Usar ajuste de Realización', 'global'));
    for (const [value, name] of Object.entries(transitions)) kind.add(new Option(name, value));
    const sync = () => {
      ms.parentElement.hidden = !Object.hasOwn(transitions, kind.value) || ['cut', 'stinger'].includes(kind.value);
      kind.title = kind.value === 'stinger' ? 'Usa el WebM y el punto de corte globales' : '';
    };
    kind.onchange = ms.onchange = () => {
      const item = target();
      if (!item) return;
      ms.value = Math.max(100, Math.min(5000, Number(ms.value) || 600));
      item.entry = { kind: kind.value, ms: Number(ms.value) };
      sync();
      summary();
      save();
    };
    return () => {
      const entry = target()?.entry;
      kind.value = entry?.kind ?? kind.options[0].value;
      ms.value = entry?.ms ?? 600;
      sync();
    };
  }
  const sceneEntry = entryControls('entry', currentScene, false);
  const bookEntry = entryControls('ep-default', () => book, true);
  const stepEntry = entryControls('ep', () => step, true);
  const destination = () => {
    const previous = book?.steps.slice(0, book.steps.indexOf(step)+1).findLast(part => part.scene);
    return previous ? scenes.get(previous.scene) : currentScene();
  };
  const effective = item => resolveEntry({kind: $('transition').value || 'cut', ms: $('duration').value},
    scenes.get(item.scene)?.entry, segmentEntry(book,item));
  const transitionLabel = item => {
    const {kind,ms} = effective(item);
    return transitions[kind] + (['cut','stinger'].includes(kind) ? '' : ' · ' + ms/1000 + ' s');
  };
  function describe() {
    el('rehearsal').hidden = true;
    if (!step) return;
    el('rehearse').disabled = !step.scene || !scenes.has(step.scene);
    el('entry-info').textContent = step.scene ? transitionLabel(step) + ' al entrar desde otra escena.' :
      'Elige una escena distinta para aplicar una transición.';
    const intro = introFor(destination(), book);
    el('intro-info').textContent = (step.news ? 'Intro al dar paso' : 'Sin intro al dar paso') +
      (intro.subtitle ? ' · «' + intro.subtitle + '»' : ' · Sin subtítulo');
  }
  el('rehearse').onclick = () => rehearse(effective(step), el('rehearsal'));
  el('preview').onclick = () => previewIntro(introFor(destination(),book).subtitle);
  el('intro').onchange = () => { book.intro = el('intro').value; describe(); save(); };
  el('subtitle').oninput = () => { book.subtitle = el('subtitle').value; describe(); save(); };
  $('news-subtitle').addEventListener('input', describe);
  const sceneName = item => item.scene ? scenes.get(item.scene)?.name ?? 'Escena ausente' : 'Mantener escena';
  function refreshWidgets() {
    for (const widget of widgets) widget.closeEditor?.();
    if (!step || !currentScene()) return;
    const target = book.steps.slice(0, book.steps.indexOf(step) + 1).findLast(s => s.scene);
    const scene = target ? scenes.get(target.scene) : currentScene();
    el('widgets').replaceChildren();
    if (scene) for (const widget of widgets) widget.editor(el('widgets'), scene, step, book.steps.slice(0, book.steps.indexOf(step) + 1));
  }
  $('episodes').addEventListener('toggle', () => { refreshWidgets(); if ($('episodes').open) summary(); });
  function refresh() {
    refreshWidgets();
    sceneEntry();
    $('entry-label').textContent = 'Entrada · ' + currentScene().name;
    el('scene').replaceChildren(new Option('Mantener escena', ''),
      ...Array.from(scenes.values(), s => new Option(s.name, s.id)));
    if (step?.scene && !scenes.has(step.scene)) el('scene').add(new Option('Escena ausente', step.scene));
    el('scene').value = step?.scene || '';
    el('character').value = step?.character || '';
    el('news').checked = !!step?.news;
    el('kind').disabled = el('ms').disabled = !step?.scene;
    summary();
  }
  function row(text, detail, selected, choose) {
    const button = document.createElement('button');
    const small = document.createElement('small');
    small.textContent = detail;
    button.append(text, small);
    button.setAttribute('aria-pressed', selected);
    button.onclick = choose;
    return button;
  }
  const duration = item => item.untimed ? 'Sin límite' : clock(item.time);
  const plannedTime = item => item.steps.some(s => s.untimed) ? 'Duración abierta' : clock(total(item.steps));
  const bookDetail = item => item.steps.length + ' segmentos · ' + plannedTime(item);
  const stepDetail = item => [duration(item),sceneName(item),item.scene && transitionLabel(item),
    item.news && 'Potaje News',item.priority !== 'Normal' && item.priority].filter(Boolean).join(' · ');
  let dragging;
  function clearDrag() {
    dragging = null;
    for (const row of el('list').children) {
      row.classList.remove('dragging');
      delete row.dataset.drop;
    }
  }
  function segmentRow(item, index) {
    const button = row((index+1) + '. ' + (item.name || 'Sin nombre'), stepDetail(item), item === step, () => select(book,item));
    button.draggable = true;
    button.ondragstart = event => {
      dragging = item;
      button.classList.add('dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('application/x-masterrec-segment', item.id);
    };
    button.ondragover = event => {
      if (!dragging || dragging === item) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      button.dataset.drop = book.steps.indexOf(dragging) < index ? 'after' : 'before';
    };
    button.ondragleave = event => { if (!button.contains(event.relatedTarget)) delete button.dataset.drop; };
    button.ondragend = clearDrag;
    button.ondrop = event => {
      event.preventDefault();
      const from = book.steps.indexOf(dragging);
      clearDrag();
      if (from < 0 || from === index) return;
      const [moved] = book.steps.splice(from,1);
      book.steps.splice(index,0,moved);
      select(book,moved);
      el('list').children[index].scrollIntoView({block:'nearest'});
      save();
    };
    return button;
  }
  function updateTotal() {
    el('free').checked = el('target').disabled = !!book.free;
    el('untimed').checked = el('time').disabled = el('warning').disabled = !!step?.untimed;
    if (book.free || book.steps.some(s => s.untimed)) {
      el('total').textContent = (book.free ? 'Sin objetivo de tiempo' : 'Objetivo ' + clock(book.target * 60)) +
        ' · ' + clock(total(book.steps.filter(s => !s.untimed))) + ' en segmentos con tiempo';
      return;
    }
    const planned = total(book.steps), diff = planned - book.target * 60;
    el('total').textContent = 'Planificado ' + clock(planned) + ' · ' + (diff === 0 ? 'En objetivo' :
      clock(Math.abs(diff)) + (diff > 0 ? ' por encima del objetivo' : ' disponibles'));
  }
  const recording = item => ({ name: item.recordName?.trim() || item.title, folder: item.folder?.trim() });
  function filenames() {
    el('filenames').textContent = ['horizontal','vertical'].map(f => recordingName(recording(book).name, f)).join(' · ');
  }
  for (const key of ['folder', 'recordName']) el(key).oninput = () => {
    book[key] = el(key).value;
    filenames();
    save();
  };
  el('browse').onclick = async () => {
    const item = book;
    el('browse').disabled = true;
    try {
      const { folder } = await request('recording-folder', 'POST');
      if (folder && item === book) {
        el('folder').value = folder;
        el('folder').oninput();
      }
    } catch (error) { alert(error.message); }
    finally { el('browse').disabled = false; }
  };
  el('export').onclick = () => {
    const { title, description, target, free, steps } = book;
    const data = { version: 1, title, description, target, free, intro:book.intro, subtitle:book.subtitle, entry:book.entry,
      steps: steps.map(({ name, time, warning, priority, script, untimed, character, news, entry }) =>
        ({ name, time, warning, priority, script, untimed, character, news, entry })) };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = safeBase(title) + '.masterrec-episode.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  el('import').onclick = () => el('json').click();
  el('json').onchange = async () => {
    const [file] = el('json').files;
    el('json').value = '';
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw Error();
      const { version, title, description = '', target, free, steps, intro, subtitle, entry } = JSON.parse(await file.text());
      if (version !== 1 || typeof title !== 'string' || typeof description !== 'string' ||
          !(Number.isFinite(target) && target >= 1 && target <= 1440) || !Array.isArray(steps)) throw Error();
      const readEntry = (value, fallback) => ({
        kind: Object.hasOwn(transitions,value?.kind) || ['scene','global'].includes(value?.kind) ? value.kind : fallback,
        ms: Math.max(100,Math.min(5000, Number(value?.ms) || 600))
      });
      const parts = steps.map(({ name, time, warning, priority, script, untimed, character, news, entry }) => {
        if (typeof name !== 'string' || typeof script !== 'string' || !Number.isInteger(time) || time < 1 || time > 86400 ||
            !Number.isFinite(warning) || warning < 0 || !['Normal','Esencial','Opcional'].includes(priority)) throw Error();
        return { ...segment(name, time), warning, priority, script, untimed: !!untimed, news: news === true,
          entry:readEntry(entry,'episode'),
          character: [...el('character').options].some(o => o.value === character) ? character : '' };
      });
      insert({ id: id(), title, description, target, free: !!free, steps: parts, entry:readEntry(entry,'scene'),
        intro: ['on','off'].includes(intro) ? intro : 'scene', subtitle: typeof subtitle === 'string' ? subtitle.slice(0,48) : '' });
    } catch { alert('Selecciona un guion de MasterRec válido de hasta 5 MB.'); }
  };
  function summary() {
    el('count').textContent = list.length ? '· ' + list.length : '· Planifica tu programa';
    const found = list.filter(item => item.title.toLowerCase().includes(el('search').value.toLowerCase()));
    el('library').replaceChildren(...found.map(item => row(item.title || 'Sin título',
      bookDetail(item), item === book, () => select(item))));
    if (!found.length) el('library').textContent = list.length ? 'Sin resultados' : 'Crea un episodio o empieza con la plantilla.';
    el('edit').hidden = !book;
    if (!book) return;
    filenames();
    updateTotal();
    describe();
    el('list').replaceChildren(...book.steps.map(segmentRow));
    el('prepare').disabled = !book.steps.length || busy;
    el('resume').hidden = !book.steps.some(s => s.id === book.cursor);
    el('resume').disabled = busy;
  }
  function select(item, part = item?.steps[0]) {
    book = item;
    step = part;
    if (book) {
      bookEntry();
      el('intro').value = book.intro ?? 'scene';
      el('subtitle').value = book.subtitle ?? '';
      for (const k of ['title', 'target', 'description', 'folder', 'recordName']) el(k).value = book[k] ?? '';
      el('step').hidden = !part;
      if (part) {
        for (const k of ['name', 'script', 'priority', 'warning']) el(k).value = part[k];
        el('time').value = clock(part.time);
        el('up').disabled = part === book.steps[0];
        el('down').disabled = part === book.steps.at(-1);
        stepEntry();
      }
    }
    if (currentScene()) refresh();
    else summary();
  }
  el('search').oninput = summary;
  function insert(item) {
    item.entry ??= {kind:'scene',ms:600};
    el('search').value = '';
    list.unshift(item);
    select(item);
    el('title').select();
    save();
  }
  el('new').onclick = () => insert({ id: id(), title: 'Nuevo episodio', target: 15, steps: [segment('Introducción', 45)] });
  el('template').onclick = () => insert({ id: id(), title: 'Reacciones', target: 15,
    steps: [['Gancho',15], ['Contexto',45], ['Primera reacción',180], ['Opinión',90], ['Segunda reacción',180],
      ['Comparativa',120], ['Momento principal',150], ['Conclusión',90], ['Despedida',30]].map(args => segment(...args)) });
  el('copy').onclick = () => insert({ ...structuredClone(book), id: id(), cursor: null, recordName: '', title: book.title + ' (copia)' });
  el('remove').onclick = () => {
    if (!confirm('¿Eliminar el episodio y su guion?')) return;
    list.splice(list.indexOf(book), 1);
    select(list[0]);
    save();
  };
  function edit(action) {
    const steps = book.steps, index = steps.indexOf(step);
    let next = step;
    if (action === 'delete') {
      if (!confirm('¿Quitar este segmento?')) return;
      steps.splice(index, 1);
      next = steps[index] ?? steps.at(-1);
    } else if (action === 'add' || action === 'clone') {
      next = action === 'add' ? { ...segment('Nuevo segmento'), untimed: !!book.free } : { ...structuredClone(step), id: id() };
      steps.splice(action === 'add' ? steps.length : index + 1, 0, next);
    } else {
      steps.splice(index, 1);
      steps.splice(index + (action === 'up' ? -1 : 1), 0, step);
    }
    select(book, next);
    save();
  }
  for (const action of ['delete','add','clone','up','down']) el(action).onclick = () => edit(action);
  el('news').onchange = () => { if (step) { step.news = el('news').checked; summary(); save(); } };
  for (const k of ['title','description','name','script','priority','scene','character']) {
    el(k).oninput = () => {
      const item = ['title','description'].includes(k) ? book : step;
      item[k] = el(k).value;
      if (k !== 'script' && k !== 'description') summary();
      if (k === 'scene') {
        el('kind').disabled = el('ms').disabled = !step.scene;
        refreshWidgets();
      }
      save();
    };
  }
  el('free').onchange = () => { book.free = el('free').checked; summary(); save(); };
  el('untimed').onchange = () => { step.untimed = el('untimed').checked; summary(); save(); };
  for (const k of ['target','time','warning']) el(k).onchange = () => {
    if (k === 'target') book.target = Math.min(1440, Math.max(1, Math.round(+el(k).value)));
    if (k === 'time') {
      const value = seconds(el(k).value);
      if (!value) alert('Usa minutos y segundos, por ejemplo 02:30. El máximo es 1440:00.');
      else step.time = value;
    }
    // Blur can happen between pointerdown and click on another segment.
    // Keep its button mounted while committing the previous duration.
    el('target').value = book.target;
    if (step && k !== 'target') {
      step.warning = Math.max(0, Math.min(step.time - 1, Math.round(+el('warning').value)));
      el('warning').value = step.warning;
      el('time').value = clock(step.time);
      el('list').querySelector('[aria-pressed=true] small').textContent = stepDetail(step);
      const detail = el('library').querySelector('[aria-pressed=true] small');
      if (detail) detail.textContent = bookDetail(book);
    }
    updateTotal();
    save();
  };

  // A prepared copy isolates the running script from library edits.
  function prepare(resume) {
    if (busy || !book?.steps.length) return;
    clearRecovery();
    const index = resume ? book.steps.findIndex(s => s.id === book.cursor) : 0;
    run = { ...structuredClone(book), index: Math.max(0, index), started: null, elapsed: 0, ready: true };
    $('episodes').open = false;
    $('presenter').hidden = false;
    display();
  }
  function display() {
    const item = run.steps[run.index], next = run.steps[run.index + 1];
    el('now').textContent = run.title + ' · ' + (run.index + 1) + '/' + run.steps.length + ' · ' + item.name + ' · ' + sceneName(item);
    el('notes').textContent = item.script || 'Sin guion';
    el('notes').scrollTop = 0;
    el('next-label').textContent = next ? 'Después · ' + next.name + ' · ' + sceneName(next) + ' · ' + duration(next) : 'Último segmento';
    el('playback').replaceChildren();
    if (!run.ready) for (const widget of widgets) widget.playback(el('playback'));
    el('next').textContent = run.ready ? 'Comenzar' : next ? 'Siguiente' : 'Finalizar episodio';
    el('back').disabled = run.ready || !run.index || busy;
    el('pause').disabled = run.ready || busy;
    el('pause').textContent = run.started === null && !run.ready ? 'Reanudar tiempo' : 'Pausar tiempo';
    el('status').textContent = run.ready ? 'Preparado · Sin cambios en la salida' : '';
    tick();
  }
  function elapsed() {
    return run.elapsed + (run.started === null ? 0 : performance.now() - run.started);
  }
  function tick() {
    if (!run) return;
    const item = run.steps[run.index], spent = Math.floor(elapsed() / 1000), left = item.time - spent;
    el('progress').hidden = !!item.untimed;
    if (item.untimed) {
      el('clock').textContent = clock(spent);
      el('pace').textContent = 'Sin límite';
      $('presenter').dataset.pace = 'ok';
      return;
    }
    el('clock').textContent = clock(spent) + ' / ' + clock(item.time);
    el('progress').value = Math.min(1, spent / item.time);
    el('pace').textContent = left <= 0 ? 'Tiempo cumplido · +' + clock(-left)
      : left <= item.warning ? 'Prepara el cierre · Faltan ' + clock(left) : 'Quedan ' + clock(left);
    $('presenter').dataset.pace = left <= 0 ? 'late' : left <= item.warning ? 'soon' : 'ok';
  }
  setInterval(tick, 500);
  function clearRecovery() {
    el('recover').replaceChildren();
    el('recover').hidden = true;
  }
  function close() {
    clearRecovery();
    run = null;
    $('presenter').hidden = true;
    summary();
  }
  async function advance(index) {
    if (!run || busy) return;
    clearRecovery();
    const item = run.steps[index];
    const original = list.find(b => b.id === run.id);
    if (!item) {
      if (original) original.cursor = null;
      save();
      close();
      return;
    }
    if (locked()) {
      el('status').textContent = 'Espera a que termine el cambio de escena o el arranque.';
      return;
    }
    if (item.scene && !scenes.has(item.scene)) {
      el('status').textContent = 'Falta la escena. Corrige el segmento y vuelve a preparar el episodio.';
      return;
    }
    busy = true;
    for (const b of $('presenter').querySelectorAll('button')) b.disabled = true;
    summary();
    let error;
    const pending = [];
    try {
      const origin = currentScene();
      const destination = scenes.get(item.scene) ?? origin;
      for (const widget of widgets) pending.push(await widget.prepare(destination, item));
      if (origin !== currentScene() || locked()) throw new Error('La escena cambió. Intenta de nuevo.');
      const applyWidgets = () => {
        for (const task of pending) task.commit();
        onTake?.(item, run);
      };
      if (destination !== origin) await switchScene(item.scene, false, segmentEntry(run,item), applyWidgets);
      else applyWidgets();
      if (item.scene && currentScene().id !== item.scene) throw new Error('No se pudo cambiar de escena.');
      Object.assign(run, { index, ready: false, started: performance.now(), elapsed: 0 });
      if (original) original.cursor = item.id;
      save();
    } catch (e) {
      error = e.message;
      if (e.recover) {
        el('recover').hidden = false;
        e.recover(el('recover'), () => advance(index), () => { el('status').textContent = ''; });
      }
    }
    finally {
      for (const task of pending) task.dispose();
      busy = false;
      el('next').disabled = el('close').disabled = false;
      display();
      if (error) el('status').textContent = error;
      summary();
    }
  }
  el('prepare').onclick = () => prepare(false);
  el('resume').onclick = () => prepare(true);
  el('next').onclick = () => advance(run.index + (run.ready ? 0 : 1));
  el('back').onclick = () => advance(run.index - 1);
  el('close').onclick = close;
  el('pause').onclick = () => {
    run.elapsed = elapsed();
    run.started = run.started === null ? performance.now() : null;
    display();
  };
  return {
    refresh, refreshWidgets, serialize: () => list,
    prepared: () => run,
    recording: () => run ? recording(list.find(item => item.id === run.id) ?? run) : undefined,
    widgetReferences(id) {
      const segmentRefs = list.flatMap(item => item.steps).filter(part => part.multimedia?.[id]);
      return {
        count: segmentRefs.length,
        clear() {
          for (const part of [...segmentRefs, ...(run?.steps ?? [])]) if (part.multimedia) delete part.multimedia[id];
        }
      };
    },
    restore(data) {
      list = Array.isArray(data) ? data.filter(b => Array.isArray(b?.steps) && typeof b.title === 'string'
        && b.steps.every(s => s?.id && Number.isFinite(s.time))) : [];
      for (const episode of list) {
        if (episode.entry) continue;
        episode.entry = { kind:'scene', ms:600 };
        for (const part of episode.steps) if (part.entry?.kind === 'scene') part.entry.kind = 'episode';
      }
      select(list[0]);
    }
  };
}
