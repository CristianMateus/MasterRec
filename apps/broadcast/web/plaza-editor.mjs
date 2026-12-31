import { createVisitors, paintVisitors, resolveWalk } from './avatar-plaza.mjs';

const initialWalk = { start: .05, end: .95, floor: .96 };
const points = ['sofa', 'tv'];
const minWalk = .08;
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const percent = value => value * 100 + '%';
const formatLabel = format => format === 'vertical' ? 'Vertical' : 'Horizontal';

export function createPlazaEditor({ getTarget, save }) {
  const panel = document.querySelector('#avatar-plaza');
  const toggle = panel.querySelector('#plaza-edit-walk');
  const controls = panel.querySelector('#plaza-walk-editor');
  const follow = controls.querySelector('#plaza-follow');
  const pets = controls.querySelector('#plaza-pets');
  const test = controls.querySelector('#plaza-rehearse');
  const info = controls.querySelector('#plaza-anchors');
  const preview = document.createElement('canvas');
  preview.className = 'plaza-rehearsal';
  preview.hidden = true;
  const sample = createVisitors();
  let started, lastPaint;
  const status = panel.querySelector('#plaza-walk-status');
  const pathFields = Object.fromEntries(['start', 'end', 'floor'].map(name =>
    [name, controls.querySelector('#plaza-walk-' + name)]));
  const pointFields = Object.fromEntries(points.map(name => [name, {
    enabled: controls.querySelector('#plaza-walk-' + name),
    group: controls.querySelector('#plaza-walk-' + name + '-fields'),
    x: controls.querySelector('#plaza-walk-' + name + '-x'),
    y: controls.querySelector('#plaza-walk-' + name + '-y')
  }]));

  const overlay = document.createElement('div');
  overlay.className = 'plaza-walk-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  const track = document.createElement('div');
  track.className = 'plaza-walk-track';
  overlay.append(preview, track);
  const handles = {};
  const symbols = { start: '↔', end: '↔', floor: '↕', sofa: 'S', tv: 'TV', cat: 'G1', cat2: 'G2', cheems: 'C' };
  for (const [name, symbol] of Object.entries(symbols)) {
    const handle = document.createElement('span');
    handle.className = 'plaza-walk-handle';
    handle.dataset.point = name;
    handle.textContent = symbol;
    overlay.append(handle);
    handles[name] = handle;
  }

  let target;
  let draft;
  let automatic;
  let drag;
  let saved;
  const opened = () => !controls.hidden;
  const isSameTarget = next => next?.canvas === target?.canvas && next?.key === target?.key;
  const setStatus = text => { if (status.textContent !== text) status.textContent = text; };
  function rehearse(active) {
    preview.hidden = !active;
    test.setAttribute('aria-pressed', String(active));
    test.textContent = active ? 'Detener prueba' : 'Probar zona';
    sample.clear();
    if (!active) return;
    started = performance.now();
    lastPaint = -Infinity;
    for (const name of ['Luna', 'Teo']) sample.visit({ name, senderId: name, room: 'preview' }, started);
  }
  test.onclick = () => rehearse(preview.hidden);
  function paintSample(walk) {
    const now = performance.now();
    if (preview.hidden || now - lastPaint < 1000 / 30) return;
    lastPaint = now;
    const w = Math.round(target.canvas.width * target.rect.w / 100);
    const h = Math.round(target.canvas.height * target.rect.h / 100);
    const scale = Math.min(1, 960 / Math.max(w, h));
    const width = Math.round(w * scale), height = Math.round(h * scale);
    if (preview.width !== width || preview.height !== height) {
      preview.width = width;
      preview.height = height;
    }
    const ctx = preview.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    const kinds = ['sofa', 'tv', 'cat', 'cat2', 'cheems'].filter(key => walk[key]);
    const turn = Math.floor((now - started) / 6400);
    const outing = kinds.length ? { start: started + turn * 6400, kind: kinds[turn % kinds.length],
      person: sample.people.get(turn % 2 ? 'Teo' : 'Luna') } : undefined;
    paintVisitors(ctx, sample.people, now, true, 0, 0, width, height, walk, outing);
  }

  function setOpen(open) {
    controls.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Cerrar editor de paseo' : 'Editar zona de paseo';
    if (!open) {
      rehearse(false);
      drag = undefined;
      overlay.remove();
    }
  }

  function showDraft() {
    const { rect } = target;
    if (overlay.parentElement !== target.canvas.parentElement) target.canvas.parentElement.append(overlay);
    Object.assign(overlay.style, {
      left: percent(rect.x / 100), top: percent(rect.y / 100),
      width: percent(rect.w / 100), height: percent(rect.h / 100)
    });
    const walk = resolveWalk(draft, target.anchors, target.raw, target.rect);
    const { start, end, floor } = walk;
    Object.assign(track.style, { left: percent(start), width: percent(end - start), top: percent(floor) });
    const coords = { start: { x: start, y: floor }, end: { x: end, y: floor },
      floor: { x: (start + end) / 2, y: floor }, ...Object.fromEntries(
        ['sofa', 'tv', 'cat', 'cat2', 'cheems'].map(key => [key, walk[key]])) };
    for (const [name, handle] of Object.entries(handles)) {
      const point = coords[name];
      handle.hidden = !point;
      handle.classList.toggle('linked', points.includes(name) ? !!draft.follow : ['cat', 'cat2', 'cheems'].includes(name));
      if (point) Object.assign(handle.style, { left: percent(point.x), top: percent(point.y) });
    }
    const linked = (draft.follow ? points : []).concat(draft.pets ? ['cat', 'cat2', 'cheems'] : []);
    const description = linked.length ? 'Puntos visibles vinculados: ' + linked.filter(key => walk[key]).length : '';
    if (info.textContent !== description) info.textContent = description;
    paintSample(walk);
  }

  function reflectFields() {
    follow.checked = !!draft.follow;
    pets.checked = !!draft.pets;
    controls.querySelector('#plaza-manual').hidden = follow.checked;
    for (const [name, field] of Object.entries(pathFields)) {
      if (document.activeElement !== field) field.value = Math.round(draft[name] * 100);
    }
    for (const name of points) {
      const fields = pointFields[name];
      const point = draft[name];
      fields.enabled.checked = !!point;
      fields.group.hidden = !point;
      if (!point) continue;
      for (const axis of ['x', 'y']) {
        if (document.activeElement !== fields[axis]) fields[axis].value = Math.round(point[axis] * 100);
      }
    }
  }

  function update() {
    reflectFields();
    showDraft();
    setStatus(formatLabel(target.format) + (automatic ? ' · Borde inferior' : ' · Zona personalizada'));
  }

  function load() {
    saved = JSON.stringify(target.walk);
    automatic = !target.walk;
    draft = structuredClone(target.walk ?? initialWalk);
  }

  function refresh() {
    const next = getTarget();
    if (toggle.disabled !== !next) toggle.disabled = !next;
    if (!next) {
      if (opened()) setOpen(false);
      target = undefined;
      setStatus('Selecciona un formato con Avatar Capture visible.');
      return;
    }
    const changed = !isSameTarget(next);
    const sameWalk = next.walk === target?.walk;
    const sameRect = !changed && ['x', 'y', 'w', 'h'].every(key => next.rect[key] === target.rect[key]);
    target = next;
    if (!opened()) {
      setStatus(formatLabel(target.format) + (target.walk ? ' · Zona personalizada' : ' · Borde inferior'));
      return;
    }
    if (changed || (!sameWalk && saved !== JSON.stringify(target.walk))) {
      rehearse(false);
      drag = undefined;
      load();
      update();
    } else if (!sameRect || draft.follow || draft.pets) {
      showDraft();
    } else paintSample(draft);
  }

  for (const [key, input] of [['follow', follow], ['pets', pets]]) input.onchange = () => {
    automatic = false;
    draft[key] = input.checked;
    update();
  };

  function setPath(name, value) {
    automatic = false;
    if (name === 'start') draft.start = clamp(value, 0, draft.end - minWalk);
    else if (name === 'end') draft.end = clamp(value, draft.start + minWalk, 1);
    else draft.floor = clamp(value);
  }

  function onNumber(field, getValue, setValue) {
    field.addEventListener('input', () => {
      if (!opened() || !Number.isFinite(field.valueAsNumber)) return;
      setValue(field.valueAsNumber / 100);
      update();
    });
    field.addEventListener('change', () => { field.value = Math.round(getValue() * 100); });
  }
  for (const [name, field] of Object.entries(pathFields)) {
    onNumber(field, () => draft[name], value => setPath(name, value));
  }
  for (const name of points) {
    const fields = pointFields[name];
    fields.enabled.addEventListener('change', () => {
      automatic = false;
      if (fields.enabled.checked) {
        const fraction = name === 'sofa' ? .30 : .70;
        draft[name] = { x: draft.start + fraction * (draft.end - draft.start), y: clamp(draft.floor - .20) };
      } else delete draft[name];
      update();
    });
    for (const axis of ['x', 'y']) {
      onNumber(fields[axis], () => draft[name]?.[axis] ?? 0, value => {
        if (draft[name]) draft[name][axis] = clamp(value);
      });
    }
  }

  overlay.addEventListener('pointerdown', event => {
    const name = event.target.dataset.point;
    if (!name || event.target.classList.contains('linked') || drag || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    drag = { name, id: event.pointerId };
    overlay.setPointerCapture(event.pointerId);
  });
  overlay.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const bounds = overlay.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = clamp((event.clientX - bounds.left) / bounds.width);
    const y = clamp((event.clientY - bounds.top) / bounds.height);
    if (points.includes(drag.name)) draft[drag.name] = { x, y };
    else setPath(drag.name, drag.name === 'floor' ? y : x);
    update();
  });
  overlay.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = undefined;
  });

  function dismiss() {
    setOpen(false);
    refresh();
    toggle.focus();
  }
  toggle.addEventListener('click', () => {
    if (opened()) return dismiss();
    refresh();
    if (!target) return;
    load();
    setOpen(true);
    update();
  });
  controls.querySelector('#plaza-walk-cancel').addEventListener('click', dismiss);
  controls.querySelector('#plaza-walk-reset').addEventListener('click', () => {
    automatic = true;
    draft = { ...initialWalk };
    update();
  });
  controls.querySelector('#plaza-walk-apply').addEventListener('click', () => {
    if (!isSameTarget(getTarget())) return refresh();
    const value = automatic ? undefined : structuredClone(draft);
    setOpen(false);
    save(value);
    refresh();
    toggle.focus();
  });
  for (const details of [panel, panel.closest('#avatar-controls')]) {
    details.addEventListener('toggle', () => { if (!details.open && opened()) setOpen(false); });
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && opened() && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    }
  }, true);
  refresh();
  return { refresh };
}
