import { confirmAction, notifyUser } from './dialogs.mjs';
import { transitions } from './motion.mjs';
import { safeBase, recordingName } from './recording-name.mjs';

// Measure once per orientation and reuse the layout for both preview and program.
export function drawSegmentTitle(ctx, banner) {
  const {width,height} = ctx.canvas;
  const portrait = height > width;
  const scale = width / (portrait ? 720 : 1280);
  const maxWidth = portrait ? 610 : 1060;
  const news = banner.kind === 'news';
  ctx.save();
  try {
    ctx.scale(scale,scale);
    const face = size => 'bold '+size+'px "Segoe UI", sans-serif';
    const key = portrait ? 'portrait' : 'landscape';
    if (!banner[key]) {
      const lines = [];
      const size = portrait ? 32 : 40;
      ctx.font = face(size);
      for (const word of banner.text.split(/\s+/)) {
        const line = lines.at(-1);
        if (line && ctx.measureText(line+' '+word).width <= maxWidth-44) lines[lines.length-1] += ' '+word;
        else lines.push(word);
      }
      const widest = Math.max(...lines.map(line=>ctx.measureText(line).width));
      banner[key] = {lines,size,width:Math.min(maxWidth,Math.max(220,widest+44))};
    }
    const layout = banner[key];
    const lineHeight = layout.size*1.23;
    const h = lineHeight*layout.lines.length + 24;
    ctx.translate(portrait ? 36 : 58,height/scale*(portrait ? .75 : .86)-h);
    ctx.fillStyle = 'rgba(9,18,24,.95)';
    ctx.fillRect(0,0,layout.width,h);
    ctx.fillStyle = news ? '#dc2545' : '#82e4bb';
    ctx.fillRect(0,0,6,h);
    ctx.fillRect(0,-34,news ? 125 : 151,34);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = news ? '#fff' : '#10241c';
    ctx.font = face(19);
    ctx.fillText(news ? 'NOTICIA' : 'SEGMENTO',17,-17);
    ctx.fillStyle = '#fff';
    ctx.font = face(layout.size);
    layout.lines.forEach((line,i)=>ctx.fillText(line,22,11+(i+.5)*lineHeight,maxWidth-44));
  } finally { ctx.restore(); }
}

export function titleFor(item) {
  const text = (item.headline?.trim() || item.name?.trim() || '').slice(0,120);
  return text && ['news','segment'].includes(item.banner) ? {text,kind:item.banner} : null;
}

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
function cloneParts(parts) {
  const ids = new Map(parts.flatMap(part=>(part.content??[]).map(layer=>[layer.id,id()])));
  return structuredClone(parts).map(part=>{
    part.id=id();
    for (const layer of part.content??[]) layer.id=ids.get(layer.id);
    if (part.omit) part.omit=part.omit.map(key=>ids.get(key)??key);
    return part;
  });
}
const segment = (name, time = 120) => ({ id: id(), name, time, warning: Math.min(30, Math.floor(time / 5)),
  priority: 'Normal', script: '', scene: '', entry: { kind: 'episode', ms: 600 } });

export function segmentEntry(episode, item) {
  return !item.entry || item.entry.kind === 'episode' ? episode.entry ?? {kind:'scene'} : item.entry;
}

export function createEpisodes({ scenes, currentScene, switchScene, save, request, locked, widgets = [], onTake, introFor, previewIntro, rehearse, layers, editExtras, programContent, editor }) {
  const $ = key => document.getElementById(key);
  const el = key => $('ep-' + key);
  let list = [], book, step, run, busy = false;
  let liveTitle, verticalTitle = false;
  function previewTitle() {
    const panel = el('banner-preview');
    const title = step && titleFor(step);
    panel.hidden = !title;
    if (!title) return;
    const canvas = panel.querySelector('canvas');
    canvas.width = verticalTitle ? 540 : 960;
    canvas.height = verticalTitle ? 960 : 540;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#334744';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    drawSegmentTitle(ctx,title);
  }
  el('banner-format').onclick = () => {
    verticalTitle = !verticalTitle;
    el('banner-format').textContent = verticalTitle ? 'Ver horizontal' : 'Ver vertical';
    previewTitle();
  };
  function updateTitleButton() {
    const toggle = el('banner-toggle');
    toggle.hidden = !liveTitle || liveTitle.scene !== currentScene();
    toggle.disabled = busy;
    toggle.textContent = liveTitle?.visible ? 'Ocultar rótulo' : 'Mostrar rótulo';
    toggle.setAttribute('aria-pressed',!!liveTitle?.visible);
  }
  el('banner-toggle').onclick = () => {
    if (liveTitle) liveTitle.visible = !liveTitle.visible;
    updateTitleButton();
  };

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
  const sceneFor = (episode, item) => {
    let target = currentScene();
    for (const part of episode.steps) {
      if (part.scene) target = scenes.get(part.scene);
      else {
        const refs = [...Object.keys(part.multimedia ?? {}), ...Object.keys(part.overlays ?? {})];
        const owns = scene => scene && refs.every(key => layers(scene).some(layer => layer.id === key));
        if (refs.length && !owns(target)) target = [...scenes.values()].find(owns) ?? target;
      }
      if (part === item) break;
    }
    return target;
  };
  const destination = () => sceneFor(book, step);
  const subtitle = () => step.caption?.trim() || introFor(destination(),book).subtitle;
  for (const option of $('voice-effect').options) el('voice').add(option.cloneNode(true));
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
    const intro = { subtitle: subtitle() };
    el('intro-info').textContent = (step.news ? 'Intro al dar paso' : 'Sin intro al dar paso') +
      (intro.subtitle ? ' · «' + intro.subtitle + '»' : ' · Sin subtítulo');
  }
  el('rehearse').onclick = () => rehearse(effective(step), el('rehearsal'));
  el('preview').onclick = () => previewIntro(subtitle(),destination()?.introOptions?.seconds);
  el('intro').onchange = () => { book.intro = el('intro').value; describe(); save(); };
  el('subtitle').oninput = () => { book.subtitle = el('subtitle').value; describe(); save(); };
  $('news-subtitle').addEventListener('input', describe);
  const sceneName = item => item.scene ? scenes.get(item.scene)?.name ?? 'Escena ausente' : 'Mantener escena';
  function refreshWidgets() {
    editor.bind(book,step,destination);
    for (const widget of widgets) widget.closeEditor?.();
    if (!step || !currentScene()) return;
    const scene = destination();
    if (!$('episodes').open || !el('shared').open) return;
    editExtras(scene, step);
    el('widgets').replaceChildren();
    if (scene) for (const widget of widgets) widget.editor(el('widgets'), scene, step, book.steps.slice(0, book.steps.indexOf(step) + 1));
  }
  $('episodes').addEventListener('toggle', () => { refreshWidgets(); if ($('episodes').open) summary(); });
  el('shared').ontoggle = refreshWidgets;
  function refresh() {
    updateTitleButton();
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
  const bookDetail = item => item.steps.length + ' segmentos · ' + plannedTime(item) +
    (item.presented?.length ? ' · '+item.steps.filter(p=>item.presented.includes(p.id)).length+' presentados' : '');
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
    if (multi) {
      button.setAttribute('role','checkbox');
      button.removeAttribute('aria-pressed');
      button.setAttribute('aria-checked', marked.has(item));
      button.onclick = () => {
        if (marked.has(item)) marked.delete(item); else marked.add(item);
        button.setAttribute('aria-checked', marked.has(item));
        updateMarked();
      };
      return button;
    }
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
    for (const key of ['less','more','minute']) el(key).disabled = !!step?.untimed;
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
    } catch (error) { notifyUser(error.message); }
    finally { el('browse').disabled = false; }
  };
  el('export').onclick = () => {
    const { title, description, target, free, steps } = book;
    const data = { version: 1, title, description, target, free, intro:book.intro, subtitle:book.subtitle, entry:book.entry,
      steps: steps.map(({ name, headline, banner, detail, caption, voice, time, warning, priority, script, untimed, character, news, entry }) =>
        ({ name, headline, banner, detail, caption, voice, time, warning, priority, script, untimed, character, news, entry })) };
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
      const parts = steps.map(({ name, headline, banner, detail, caption, voice, time, warning, priority, script, untimed, character, news, entry }) => {
        if (typeof name !== 'string' || typeof script !== 'string' || !Number.isInteger(time) || time < 1 || time > 86400 ||
            !Number.isFinite(warning) || warning < 0 || !['Normal','Esencial','Opcional'].includes(priority)) throw Error();
        return { ...segment(name, time), warning, priority, script, untimed: !!untimed, news: news === true,
          headline: typeof headline === 'string' ? headline.slice(0,120) : '',
          banner: ['news','segment'].includes(banner) ? banner : '',
          detail: typeof detail === 'string' ? detail : '', caption: typeof caption === 'string' ? caption.slice(0,48) : '',
          voice: [...el('voice').options].some(option => option.value === voice) ? voice : '',
          entry:readEntry(entry,'episode'),
          character: [...el('character').options].some(o => o.value === character) ? character : '' };
      });
      insert({ id: id(), title, description, target, free: !!free, steps: parts, entry:readEntry(entry,'scene'),
        intro: ['on','off'].includes(intro) ? intro : 'scene', subtitle: typeof subtitle === 'string' ? subtitle.slice(0,48) : '' });
    } catch { notifyUser('Selecciona un guion de MasterRec válido de hasta 5 MB.'); }
  };
  let multi = false;
  const marked = new Set();
  function updateMarked() {
    el('selected').textContent = marked.size + ' seleccionados';
    for (const key of ['set-time','bulk-copy','move','bulk-delete']) el(key).disabled =
      !marked.size || (key === 'move' && book.id === el('destination').value);
  }
  function setMulti(enabled) {
    multi = enabled;
    marked.clear();
    el('multi').setAttribute('aria-pressed', enabled);
    el('bulk').hidden = !enabled;
    el('destination').replaceChildren(...list.map(b => new Option(b.title,b.id)));
    if (enabled) updateMarked();
  }
  el('multi').onclick = () => { setMulti(!multi); summary(); };
  el('destination').onchange = updateMarked;
  el('all').onclick = () => {
    if (marked.size === book.steps.length) marked.clear();
    else book.steps.forEach(item => marked.add(item));
    updateMarked(); summary();
  };
  for (const action of ['set-time','bulk-copy','move','bulk-delete']) el(action).onclick = async () => {
    const parts = book.steps.filter(item => marked.has(item));
    if (!parts.length) return;
    const target = list.find(item => item.id === el('destination').value);
    if (action === 'set-time') {
      const time = seconds(el('bulk-time').value);
      if (!time) return notifyUser('Usa un tiempo como 02:30.');
      for (const item of parts) Object.assign(item,{ time, untimed:false, warning: Math.min(item.warning,time-1) });
    } else {
      if (action === 'bulk-delete' && !await confirmAction('¿Eliminar ' + parts.length + ' segmentos de ' + book.title + '?')) return;
      if (action !== 'bulk-delete') {
        if (!target || (action === 'move' && target === book)) return;
        const copies=cloneParts(parts);
        copies.forEach((item,i)=>{ item.scene=sceneFor(book,parts[i])?.id ?? item.scene; });
        target.steps.push(...copies);
      }
      if (action !== 'bulk-copy') {
        book.steps = book.steps.filter(item => !marked.has(item));
        if (parts.some(item => item.id === book.cursor)) book.cursor = null;
      }
    }
    select(book, book.steps.includes(step) ? step : book.steps[0]); save();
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
    setMulti(false);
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
        for (const k of ['headline','banner','detail','caption','voice']) el(k).value = part[k] ?? '';
        previewTitle();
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
  el('copy').onclick = () => insert({ ...structuredClone(book), id: id(), cursor: null, presented:[], recordName: '', title: book.title + ' (copia)' });
  el('remove').onclick = async () => {
    if (!await confirmAction('¿Eliminar el episodio y su guion?')) return;
    list.splice(list.indexOf(book), 1);
    select(list[0]);
    save();
  };
  async function edit(action) {
    const steps = book.steps, index = steps.indexOf(step);
    let next = step;
    if (action === 'delete') {
      if (!await confirmAction('¿Quitar este segmento?')) return;
      steps.splice(index, 1);
      next = steps[index] ?? steps.at(-1);
    } else if (action === 'clone') {
      [next] = cloneParts([step]);
      steps.splice(index + 1, 0, next);
    } else {
      steps.splice(index, 1);
      steps.splice(index + (action === 'up' ? -1 : 1), 0, step);
    }
    select(book, next);
    save();
  }
  for (const action of ['delete','clone','up','down']) el(action).onclick = () => edit(action);
  el('add').onclick = () => { el('create-form').reset(); el('create').showModal(); };
  el('cancel').onclick = () => el('create').close();
  el('create-form').onsubmit = event => {
    event.preventDefault();
    const detail = el('create-detail').value.trim();
    if (!detail) return el('create-detail').focus();
    const item = { ...segment(el('create-name').value.trim()), detail, news:el('create-news').checked, untimed:!!book.free };
    el('create').close();
    book.steps.push(item);
    select(book,item); save();
    el('list').lastElementChild.scrollIntoView({block:'nearest'});
  };
  for (const [key,delta] of [['less',-15],['more',15],['minute',60]]) el(key).onclick = () => {
    el('time').value = clock(Math.min(86400,Math.max(1,step.time+delta)));
    el('time').onchange();
  };
  el('news').onchange = () => { if (step) { step.news = el('news').checked; summary(); save(); } };
  for (const k of ['title','description','name','script','priority','scene','character','headline','banner','detail','caption','voice']) {
    el(k).oninput = () => {
      const item = ['title','description'].includes(k) ? book : step;
      item[k] = el(k).value;
      if (['name','headline','banner'].includes(k)) previewTitle();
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
      if (!value) notifyUser('Usa minutos y segundos, por ejemplo 02:30. El máximo es 1440:00.');
      else step.time = value;
    }
    // Blur can happen between pointerdown and click on another segment.
    // Keep its button mounted while committing the previous duration.
    el('target').value = book.target;
    if (step && k !== 'target') {
      step.warning = Math.max(0, Math.min(step.time - 1, Math.round(+el('warning').value)));
      el('warning').value = step.warning;
      el('time').value = clock(step.time);
      const row = el('list').querySelector('[aria-pressed=true] small');
      if (row) row.textContent = stepDetail(step);
      const detail = el('library').querySelector('[aria-pressed=true] small');
      if (detail) detail.textContent = bookDetail(book);
    }
    updateTotal();
    save();
  };

  // A prepared copy isolates the running script from library edits.
  function prepare(resume) {
    if (busy || !book?.steps.length) return;
    scroll(false);
    clearRecovery();
    const index = resume ? book.steps.findIndex(s => s.id === book.cursor) : 0;
    run = { ...structuredClone(book), index: Math.max(0, index), started: null, elapsed: 0, ready: true, decks:[] };
    run.warnings = editor.check(book);
    if (!resume) run.presented=[];
    $('episodes').open = false;
    $('presenter').hidden = false;
    display();
  }
  let scrolling = false, lastScroll, position = 0, displayed, frame;
  function scrollFrame(now) {
    if (!scrolling) return;
    const notes = el('notes');
    if (run?.started != null && !busy) {
      position += Math.min(100,now-lastScroll) * Number(el('speed').value)/1000;
      notes.scrollTop = position;
      if (position >= notes.scrollHeight-notes.clientHeight) return scroll(false);
    }
    lastScroll = now;
    frame = requestAnimationFrame(scrollFrame);
  }
  function scroll(enabled) {
    cancelAnimationFrame(frame);
    scrolling = enabled;
    el('scroll').setAttribute('aria-pressed',enabled);
    el('scroll').textContent = enabled ? 'Ⅱ Detener lectura' : '▶ Teleprompter';
    if (enabled) {
      const notes = el('notes');
      position = notes.scrollTop + notes.clientHeight >= notes.scrollHeight ? 0 : notes.scrollTop;
      lastScroll = performance.now();
      frame = requestAnimationFrame(scrollFrame);
    }
  }
  el('scroll').onclick = () => scroll(!scrolling);
  el('notes').onwheel = () => scroll(false);
  el('font').onclick = () => el('font').setAttribute('aria-pressed',el('notes').classList.toggle('large'));
  // Keep playback cursors out of the saved episode. Each widget follows its own interval.
  function startDecks(item,scene) {
    run.decks = [];
    for (const source of programContent.active()) {
      if (!source.files.length || source.kind==='music' || (!source.presenter && source.files.length===1)) continue;
      const interval = (source.files[source.index].seconds || source.seconds)*1000;
      run.decks.push({source,scene,cue:source,keys:source.files.map(f=>f.key),index:source.index,interval,
        due:interval,paused:source.mode!=='auto',local:true});
    }
    for (const [key,cue] of Object.entries(item.multimedia ?? {})) {
      if (!cue.steps?.length) continue;
      const source = layers(scene).find(layer => layer.id === key);
      if (!source) continue;
      const interval = 1000 * Math.min(3600,Math.max(1,Number(cue.seconds) || 5));
      run.decks.push({source,scene,cue,keys:[cue.key,...cue.steps],index:0,
        interval, due:interval, paused:cue.mode !== 'auto'});
    }
    run.activeDeck = run.decks[0];
  }
  function showDecks() {
    const panel = el('decks');
    panel.replaceChildren();
    for (const deck of run.decks) {
      const row = document.createElement('div');
      row.className = 'deck-live';
      row.dataset.active = deck === run.activeDeck;
      const name = document.createElement('strong');
      name.textContent = deck.source.name;
      const count = document.createElement('span');
      count.textContent = (deck.index+1) + ' / ' + deck.keys.length;
      row.append(name,count);
      const control = (text,title,action,disabled) => {
        const button = document.createElement('button');
        button.textContent = text;
        button.title = title;
        button.setAttribute('aria-label',title+' · '+deck.source.name);
        button.disabled = !!disabled;
        button.onclick = () => { run.activeDeck = deck; action(); };
        row.append(button);
      };
      control('←','Recurso anterior',()=>moveDeck(deck,-1), !deck.index);
      control('→','Recurso siguiente',()=>moveDeck(deck,1), deck.index === deck.keys.length-1);
      if (deck.local) {
        const jump = document.createElement('select');
        jump.setAttribute('aria-label','Saltar a recurso');
        deck.source.files.forEach((file,i)=>jump.add(new Option((i+1)+' · '+file.name,i)));
        jump.value = deck.index;
        jump.onchange = () => { run.activeDeck=deck; moveDeck(deck,+jump.value-deck.index); };
        row.append(jump);
      }
      if (deck.cue.mode === 'auto') control(deck.paused ? 'Reanudar' : 'Pausar','Alternar avance automático',()=>{
        deck.paused = !deck.paused;
        deck.due = elapsed()+deck.interval;
        showDecks();
      },!deck.local && deck.index === deck.keys.length-1);
      panel.append(row);
    }
  }
  function moveDeck(deck,delta) {
    const index = deck.index+delta;
    if (!deck.keys[index] || busy || !run?.decks.includes(deck)) return;
    if (currentScene() !== deck.scene || !(deck.local ? programContent.active() : layers(deck.scene)).includes(deck.source)) {
      deck.paused = true;
      showDecks();
      el('status').textContent = 'Vuelve a la escena del segmento para continuar la presentación.';
      return;
    }
    if (!deck.local) return advance(run.index,{deck,index,previousKey:deck.source.currentKey});
    if (deck.loading || locked()) return;
    deck.loading=true;
    programContent.change(deck.source,index).then(()=>{
      deck.index=index;
      deck.interval=(deck.source.files[index].seconds || deck.source.seconds)*1000;
      deck.due=elapsed()+deck.interval;
      if (run?.decks.includes(deck)) { showDecks(); liveControls(); }
    }).catch(error=>{
      deck.paused=true;
      if (run?.decks.includes(deck)) { el('status').textContent=error.message; showDecks(); }
    }).finally(()=>{deck.loading=false;});
  }
  document.addEventListener('keydown',event => {
    if (!run?.activeDeck || event.defaultPrevented || event.repeat || event.altKey || event.metaKey ||
        event.shiftKey || event.ctrlKey || !['ArrowLeft','ArrowRight'].includes(event.key) ||
        document.querySelector('dialog[open]') || event.target.isContentEditable ||
        event.target.closest('input,textarea,select,[contenteditable],.mini-stage,#episodes,.screen')) return;
    event.preventDefault();
    moveDeck(run.activeDeck,event.key === 'ArrowLeft' ? -1 : 1);
  });
  setInterval(() => {
    if (!run || run.ready || busy || locked() || run.started === null || !el('recover').hidden) return;
    for (const deck of run.decks) {
      if (deck.local && !programContent.active().includes(deck.source)) { deck.paused=true; continue; }
      if (deck.local && !deck.paused && !deck.loading && !deck.source.hidden) {
        const file = deck.source.files[deck.index];
        const video = deck.source.media;
        const done = file.untilEnd && video instanceof HTMLVideoElement ? video.ended : elapsed()>=deck.due;
        if (!done) continue;
        if (deck.index+1<deck.keys.length) moveDeck(deck,1);
        else if (deck.cue.end==='loop') moveDeck(deck,-deck.index);
        else {
          deck.paused=true;
          if (deck.cue.end==='hide') { programContent.toggle(deck.source); liveControls(); }
          showDecks();
          if (deck.cue.end==='next') { void advance(run.index+1); return; }
        }
        continue;
      }
      if (!deck.paused && deck.source.currentKey !== deck.keys[deck.index]) {
        deck.paused = true;
        showDecks();
      }
    }
    const due = run.decks.find(d => !d.local && !d.paused && d.index+1 < d.keys.length && elapsed() >= d.due);
    if (due) void moveDeck(due,1);
  },100);
  function liveControls() {
    const panel=el('live-content');
    panel.replaceChildren();
    for (const layer of programContent.active()) {
      const button=document.createElement('button');
      button.textContent=(layer.hidden?'Mostrar ':'Ocultar ')+layer.name;
      button.setAttribute('aria-pressed',!layer.hidden);
      button.onclick=()=>{ programContent.toggle(layer); liveControls(); };
      panel.append(button);
      if (layer.media instanceof HTMLVideoElement && !layer.media.srcObject) {
        const pause=document.createElement('button');
        pause.textContent='▶ / Ⅱ';
        pause.title=layer.name;
        pause.onclick=()=>layer.media.paused ? layer.media.play().catch(e=>el('status').textContent=e.message) : layer.media.pause();
        panel.append(pause);
      }
    }
  }
  function display() {
    updateTitleButton();
    const item = run.steps[run.index], next = run.steps[run.index + 1];
    el('now').textContent = run.title + ' · ' + (run.index + 1) + '/' + run.steps.length + ' · ' + (item.headline || item.name) + ' · ' + sceneName(item);
    if (displayed !== item) {
      displayed = item;
      el('notes').textContent = [item.detail,item.script].filter(Boolean).join('\n\n') || 'Sin guion';
      el('notes').scrollTop = position = 0;
    }
    for (const k of ['restart','scroll','font']) el(k).disabled = busy || (k === 'restart' && run.ready);
    el('next-label').textContent = next ? 'Después · ' + next.name + ' · ' + sceneName(next) + ' · ' + duration(next) : 'Último segmento';
    $('ec-next-preview').disabled=busy || (!run.ready && !next);
    $('ec-live-quick').disabled=busy || run.ready;
    el('playback').replaceChildren();
    liveControls();
    if (!run.ready) for (const widget of widgets) widget.playback(el('playback'));
    el('next').textContent = run.ready ? 'Comenzar' : next ? 'Siguiente' : 'Finalizar episodio';
    showDecks();
    el('back').disabled = run.ready || !run.index || busy;
    el('pause').disabled = run.ready || busy;
    el('pause').textContent = run.started === null && !run.ready ? 'Reanudar tiempo' : 'Pausar tiempo';
    el('status').textContent = run.ready ? 'Preparado · Sin cambios en la salida' +
      (run.warnings.length ? ' · '+run.warnings.length+' avisos · '+run.warnings[0] : '') : '';
    tick();
  }
  function elapsed() {
    return run.elapsed + (run.started === null ? 0 : performance.now() - run.started);
  }
  function tick() {
    if (run && !run.ready) for (const layer of programContent.active()) {
      if (layer.kind==='countdown') layer.elapsed=elapsed();
    }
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
    programContent.clear();
    liveTitle = null;
    scroll(false);
    displayed = null;
    clearRecovery();
    run = null;
    $('presenter').hidden = true;
    summary();
  }
  async function advance(index, slide = null, restart = false) {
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
    if (!slide) summary();
    let error;
    const pending = [];
    try {
      const origin = currentScene();
      const destination = slide ? origin : sceneFor(run,item) ?? origin;
      if (!slide) pending.push(await programContent.prepare(run,index,destination,run.ready || restart));
      const cue = slide ? { multimedia:{ [slide.deck.source.id]: {
        ...slide.deck.cue,key:slide.deck.keys[slide.index],position:slide.index
      } } } : item;
      for (const widget of widgets) pending.push(await widget.prepare(destination, cue));
      if (origin !== currentScene() || locked()) throw new Error('La escena cambió. Intenta de nuevo.');
      if (slide && slide.deck.source.currentKey !== slide.previousKey) throw new Error('Cambió el recurso en pantalla. Reintenta el paso.');
      const applyWidgets = () => {
        for (const task of pending) task.commit();
        if (!slide) {
          const title = titleFor(item);
          liveTitle = title ? {title,scene:destination,visible:true} : null;
          onTake?.(item, run, run.ready || restart);
        }
      };
      if (destination !== origin) await switchScene(destination.id, false, segmentEntry(run,item), applyWidgets);
      else applyWidgets();
      if (currentScene() !== destination) throw new Error('No se pudo cambiar de escena.');
      if (slide) {
        slide.deck.index = slide.index;
        slide.deck.due = elapsed()+slide.deck.interval;
      } else {
        displayed = null;
        Object.assign(run, { index, ready: false, started: performance.now(), elapsed: 0 });
        startDecks(item,destination);
        if (restart) run.presented=[];
        run.presented=[...new Set([...(run.presented??[]),item.id])];
        if (original) { original.cursor = item.id; original.presented=[...run.presented]; }
        save();
      }
    } catch (e) {
      if (slide) slide.deck.paused = true;
      error = e.message;
      if (e.recover) {
        el('recover').hidden = false;
        e.recover(el('recover'), () => advance(index,slide,restart), () => { el('status').textContent = ''; });
      }
    }
    finally {
      for (const task of pending) task.dispose();
      busy = false;
      el('next').disabled = el('close').disabled = false;
      display();
      if (error) el('status').textContent = error;
      if (!slide) summary();
    }
  }
  el('prepare').onclick = () => prepare(false);
  el('resume').onclick = () => prepare(true);
  el('next').onclick = () => advance(run.index + (run.ready ? 0 : 1));
  el('back').onclick = () => advance(run.index-1);
  el('restart').onclick = async () => {
    if (await confirmAction('¿Volver al primer segmento y reiniciar el reloj y la cinta al aire?')) void advance(0,null,true);
  };
  el('close').onclick = close;
  el('pause').onclick = () => {
    run.elapsed = elapsed();
    run.started = run.started === null ? performance.now() : null;
    display();
  };
  function upcoming() {
    if (busy || !run || run.id!==book?.id || !step) return -1;
    const index=run.steps.findIndex(part=>part.id===step.id);
    return index>=run.index+Number(!run.ready) ? index : -1;
  }
  $('ec-update').onclick=()=>{
    const index=upcoming();
    if (index<0) return;
    run.steps[index]=structuredClone(step);
    run.warnings=editor.check(run);
    display();
    $('ec-status').textContent='Segmento actualizado en el presentador.';
  };
  editor.init({sceneFor,select,summary,refreshWidgets,segment,save,books:()=>list,upcoming,
    current:()=>({book,step}),running:()=>run,update:()=>{ if (run) display(); }});
  return {
    refresh, refreshWidgets, serialize: () => list,
    prepared: () => run,
    busy: () => busy,
    title: scene => liveTitle?.scene === scene && liveTitle?.visible ? liveTitle.title : null,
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
