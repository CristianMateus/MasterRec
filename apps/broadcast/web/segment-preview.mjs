import { dragPicture, resetCrop, sourcePlacement, trimByValue } from './transforms.mjs';

// Rebuilding the episode controls must not discard an unapplied edit. Only
// geometry and view state survive here, never a decoder or a live connection.
const sessions = new WeakMap();
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const defaultView = () => ({ scale: 1, x: 0, y: 0 });

function sessionFor(scene, source) {
  if (!sessions.has(scene)) sessions.set(scene, new Map());
  const widgets = sessions.get(scene);
  if (!widgets.has(source.id)) widgets.set(source.id, { drafts: {}, dirty: new Set(), views: {}, history: {} });
  const state = widgets.get(source.id);
  for (const [key, box] of Object.entries(source.boxes)) {
    if (!state.dirty.has(key)) {
      state.drafts[key] = structuredClone(box);
      state.history[key] = { undo: [], redo: [] };
    }
    state.views[key] ??= defaultView();
  }
  return state;
}

export function segmentPreview({ parent, scene, source, layers, history, liveSources, load, drawLayer, applyFrame }) {
  const formats = Object.keys(source.boxes).filter(f => scene.outputs[f]?.enabled && source.boxes[f].included !== false);
  const panel = document.createElement('section');
  panel.className = 'segment-preview';
  parent.append(panel);
  if (!formats.length) {
    panel.textContent = 'Este widget no está incluido en los formatos activos.';
    return;
  }
  panel.innerHTML = `
    <div class="mini-bar"><strong>Vista privada</strong><select aria-label="Formato de la miniatura"></select></div>
    <div class="mini-stage" tabindex="0" aria-label="Encuadre del widget. Alt para recortar y Mayús para estirar.">
      <div class="mini-frame">
        <canvas></canvas>
        <div class="alignment-guides" hidden><span></span><span></span></div>
        <div class="transform"></div>
      </div>
    </div>
    <div class="mini-bar">
      <button type="button" data-mini="crop" aria-pressed="false">Recortar</button>
      <button type="button" data-mini="reset">Quitar recorte</button>
      <button type="button" data-mini="center">Centrar vista</button>
      <button type="button" data-mini="expand">Ampliar vista</button>
    </div>
    <small>Arrastra o usa las flechas para mover. Alt recorta, Mayús estira y Ctrl + rueda amplía.</small>
    <details><summary>Posición, tamaño y recorte (%)</summary><div></div></details>
    <div class="mini-bar"><label>Ajuste<select><option value="contain">Encajar</option><option value="cover">Rellenar</option><option value="stretch">Estirar</option></select></label>
      <button type="button" data-mini="undo" aria-label="Deshacer ajuste" title="Deshacer (Ctrl+Z)">↶</button>
      <button type="button" data-mini="redo" aria-label="Rehacer ajuste" title="Rehacer (Ctrl+Y)">↷</button>
    </div>
    <div class="mini-bar"><button type="button" data-mini="discard">Descartar</button>
      <button type="button" data-mini="apply" disabled>Aplicar a escena</button></div>
    <small role="status"></small>`;
  const canvas = panel.querySelector('canvas');
  const stage = panel.querySelector('.mini-stage');
  const frame = panel.querySelector('.mini-frame');
  const overlay = panel.querySelector('.transform');
  const guides = panel.querySelector('.alignment-guides');
  const ctx = canvas.getContext('2d');
  const [formatMenu, fit] = panel.querySelectorAll('select');
  const button = key => panel.querySelector('[data-mini="' + key + '"]');
  const status = panel.querySelector('[role=status]');
  const fields = {};
  const state = sessionFor(scene, source);
  const { drafts, dirty, views } = state;
  let format = formats.includes(state.format) ? state.format : formats[0];
  let drag, closed = false, cropping = false;
  const frames = new Map();
  const resources = [];
  const selected = () => drafts[format];
  const placement = () => sourcePlacement(selected(), canvas, frames.get(source.id));
  for (const f of formats) formatMenu.add(new Option(f === 'horizontal' ? 'Horizontal' : 'Vertical', f));
  formatMenu.value = format;
  formatMenu.onchange = () => {
    finish();
    state.format = format = formatMenu.value;
    cropping = false;
    paint();
  };
  for (const handle of ['n','ne','e','se','s','sw','w','nw']) {
    const grip = document.createElement('span');
    grip.dataset.handle = handle;
    overlay.append(grip);
  }
  const visible = layers.filter(s => !['audio','audioinput'].includes(s.kind));
  function updateView() {
    const { scale, x, y } = views[format];
    frame.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
    stage.dataset.format = format;
  }
  function paint() {
    if (closed) return;
    updateView();
    const wide = format === 'horizontal';
    const scale = panel.classList.contains('expanded') ? 2 : 1;
    const w = (wide ? 640 : 360)*scale, h = (wide ? 360 : 640)*scale;
    if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
    ctx.fillStyle = '#0b1010';
    ctx.fillRect(0, 0, w, h);
    const box = selected();
    const mediaPlacement = placement();
    for (const [key, field] of Object.entries(fields)) {
      if (document.activeElement !== field) field.value = Number((box[key] ?? box.crop[key]).toFixed(1));
    }
    fit.value = box.fit;
    button('apply').disabled = button('discard').disabled = !dirty.size;
    button('undo').disabled = !state.history[format].undo.length;
    button('redo').disabled = !state.history[format].redo.length;
    button('crop').setAttribute('aria-pressed', cropping);
    button('reset').disabled = !Object.values(box.crop).some(Boolean);
    status.textContent = !box.visible ? 'La capa está oculta en este formato.' :
      dirty.size ? 'Cambios pendientes en ' + [...dirty].join(' y ') + '. Al aplicar se actualiza toda la escena.' : '';
    for (const layer of visible.sort((a,b) => a.boxes[format].order - b.boxes[format].order)) {
      const b = layer === source ? box : layer.boxes[format];
      if (!b.visible || b.included === false) continue;
      const media = frames.get(layer.id);
      if (media === null) continue;
      if (media && (media.naturalWidth || media.videoWidth)) {
        drawLayer(ctx, canvas, { media }, b);
      } else {
        const x = b.x * w / 100, y = b.y * h / 100;
        ctx.fillStyle = '#243633';
        ctx.fillRect(x,y,b.w*w/100,b.h*h/100);
        ctx.fillStyle = '#bdcfca';
        ctx.font = '18px Segoe UI';
        ctx.fillText(layer.name, x+6, y+21, Math.max(1,b.w*w/100-12));
      }
    }
    const r = mediaPlacement?.visible ?? box;
    Object.assign(overlay.style, { left: r.x+'%', top: r.y+'%', width: r.w+'%', height: r.h+'%' });
    overlay.dataset.crop = cropping || drag?.kind === 'crop';
  }
  function changed(before) {
    const log = state.history[format];
    if (before && !same(before, selected())) {
      log.undo.push(before);
      if (log.undo.length > 40) log.undo.shift();
      log.redo.length = 0;
    }
    if (same(selected(), source.boxes[format])) dirty.delete(format);
    else dirty.add(format);
    paint();
  }
  function replay(redo) {
    const log = state.history[format];
    const previous = (redo ? log.redo : log.undo).pop();
    if (!previous) return;
    (redo ? log.undo : log.redo).push(selected());
    drafts[format] = previous;
    changed();
  }
  button('undo').onclick = () => replay(false);
  button('redo').onclick = () => replay(true);
  button('expand').onclick = () => {
    const expanded = panel.classList.toggle('expanded');
    button('expand').textContent = expanded ? 'Reducir vista' : 'Ampliar vista';
    paint();
    if (expanded) stage.focus({preventScroll:true});
  };
  panel.onkeydown = e => {
    if (e.key === 'Escape' && panel.classList.contains('expanded')) button('expand').click();
    if (e.target === stage && !drag && e.key.startsWith('Arrow')) {
      e.preventDefault();
      e.stopPropagation();
      const axis = ['ArrowLeft','ArrowRight'].includes(e.key) ? 'x' : 'y';
      const delta = ['ArrowLeft','ArrowUp'].includes(e.key) ? -1 : 1;
      edit(box => { box[axis] += delta * (e.shiftKey ? 1 : .1); });
      return;
    }
    if (e.target.matches('input,select') || !e.ctrlKey) return;
    const key = e.key.toLowerCase();
    if (!['z','y'].includes(key)) return;
    e.preventDefault();
    if (!drag) replay(key === 'y' || e.shiftKey);
  };
  const edit = fn => {
    const before = structuredClone(selected());
    fn(selected());
    changed(before);
  };
  for (const [key,title] of [['x','Izquierda'],['y','Arriba'],['w','Ancho'],['h','Alto'],
    ['left','Recorte izq.'],['right','Recorte der.'],['top','Recorte superior'],['bottom','Recorte inferior']]) {
    const label = document.createElement('label');
    label.textContent = title;
    const input = fields[key] = document.createElement('input');
    input.type = 'number';
    input.step = .1;
    input.onchange = () => edit(box => {
      if (!Number.isFinite(input.valueAsNumber)) return;
      if (key.length > 1) trimByValue(box, placement(), key, input.valueAsNumber);
      else box[key] = clamp(input.valueAsNumber, 'wh'.includes(key) ? 1 : -100, 200);
    });
    label.append(input);
    panel.querySelector('details > div').append(label);
  }
  fit.onchange = () => edit(box => { box.fit = fit.value; delete box.content; });
  button('crop').onclick = () => { cropping = !cropping; paint(); };
  button('reset').onclick = () => edit(box => resetCrop(box, placement()));
  button('center').onclick = () => { views[format] = defaultView(); updateView(); };
  button('discard').onclick = () => {
    for (const f of dirty) {
      drafts[f] = structuredClone(source.boxes[f]);
      state.history[f] = { undo: [], redo: [] };
    }
    dirty.clear();
    paint();
  };
  button('apply').onclick = () => {
    const pending = new Set(dirty);
    dirty.clear();
    applyFrame(scene, source, drafts, pending);
  };
  stage.onwheel = e => {
    if (!e.ctrlKey || drag) return;
    e.preventDefault();
    const view = views[format], bounds = stage.getBoundingClientRect();
    const scale = clamp(view.scale * Math.exp(-e.deltaY * .0018), .27, 3);
    const x = e.clientX - bounds.left - bounds.width/2;
    const y = e.clientY - bounds.top - bounds.height/2;
    views[format] = { scale, x: x + (view.x-x)*scale/view.scale, y: y + (view.y-y)*scale/view.scale };
    updateView();
  };
  stage.onpointerdown = e => {
    if (drag || ![0,1].includes(e.button)) return;
    const bounds = canvas.getBoundingClientRect();
    const x = (e.clientX-bounds.left)*100/bounds.width, y = (e.clientY-bounds.top)*100/bounds.height;
    const box = selected(), picture = placement();
    const r = picture?.visible ?? box;
    const handle = e.target.dataset.handle;
    if (e.button === 1) {
      drag = { pan: true, x: e.clientX-views[format].x, y: e.clientY-views[format].y };
    } else {
      if (!handle && (x < r.x || y < r.y || x > r.x+r.w || y > r.y+r.h)) return;
      if (!picture && (cropping || e.altKey)) {
        status.textContent = 'Conecta o elige un recurso para recortar la imagen.';
        return;
      }
      drag = { box, original: structuredClone(box), x, y, bounds, handle, placement: picture, crop: cropping || e.altKey };
    }
    drag.id = e.pointerId;
    e.preventDefault();
    stage.focus({ preventScroll: true });
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove = e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.pan) {
      Object.assign(views[format], { x: e.clientX-drag.x, y: e.clientY-drag.y });
      updateView();
      return;
    }
    const { bounds, x, y, handle } = drag;
    const dx = (e.clientX-bounds.left)*100/bounds.width-x;
    const dy = (e.clientY-bounds.top)*100/bounds.height-y;
    if (!drag.kind) {
      if (Math.hypot(dx*bounds.width/100,dy*bounds.height/100) < 2) return;
      drag.kind = drag.placement && (drag.crop || e.altKey) ? 'crop' : handle ? 'resize' : 'move';
    }
    if (dragPicture(drag, dx, dy, e.shiftKey)) {
      const { x, y } = drag.snap;
      guides.children[0].style.left = (x.guide ?? 50) + '%';
      guides.children[1].style.top = (y.guide ?? 50) + '%';
      guides.children[0].dataset.snapped = x.guide !== null;
      guides.children[1].dataset.snapped = y.guide !== null;
      guides.hidden = false;
    }
    paint();
    const current = placement()?.visible ?? selected();
    status.textContent = 'X ' + current.x.toFixed(1) + '% · Y ' + current.y.toFixed(1) +
      '% · ' + current.w.toFixed(1) + ' × ' + current.h.toFixed(1) + '%';
  };
  function finish() {
    if (!drag) return;
    const completed = drag;
    drag = null;
    guides.hidden = true;
    if (completed.kind) changed(completed.original);
  }
  stage.onlostpointercapture = finish;
  stage.onpointerup = finish;
  for (const layer of visible) {
    const current = liveSources.get(layer.id);
    let key = layer.asset;
    if (layer.kind === 'multimedia') {
      const cue = history.findLast(part => {
        const k = part.multimedia?.[layer.id]?.key;
        return k && !['pause','resume'].includes(k);
      });
      key = cue?.multimedia[layer.id].key;
      if (key === 'hide') { frames.set(layer.id,null); continue; }
    }
    if (!key || key === current?.currentKey || (layer.asset && current?.media)) {
      frames.set(layer.id, current?.media);
      continue;
    }
    load(key).then(resource => {
      if (closed) return resource.dispose();
      resources.push(resource);
      frames.set(layer.id, resource.media);
      paint();
    }).catch(() => { /* Keep a labeled placeholder for an offline resource. */ });
  }
  paint();
  return () => {
    closed = true;
    finish();
    for (const resource of resources) resource.dispose();
  };
}
