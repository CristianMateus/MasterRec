import { filteredSpeech } from './chat-policy.mjs';

const colors = ['#ffb341','#6be1c3','#fe8cb5','#b399ff','#73ceff','#d0ef6a'];
const capacity = colors.length;
const roseGiftId = '5655';
const bouquetDuration = 6500;
const formats = ['horizontal', 'vertical'];
const outingDuration = 5400;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const isFraction = value => Number.isFinite(value) && value >= 0 && value <= 1;
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

function hasPoint(point) {
  return isFraction(point?.x) && isFraction(point?.y);
}

export function normalizePlazaWalk(raw) {
  if (!raw) return;
  const { start, end, floor } = raw;
  if (!isFraction(start) || !isFraction(end) || !isFraction(floor) || end - start < .08 - 1e-9) return;
  const walk = { start, end, floor };
  for (const kind of ['sofa', 'tv']) {
    if (hasPoint(raw[kind])) walk[kind] = { x: raw[kind].x, y: raw[kind].y };
  }
  return walk;
}

export function createPlazaOutings(random = Math.random) {
  const plans = new Map();
  function pause(now) {
    return now + 3000 + random() * 5000;
  }
  return {
    tick(now, people, routes, outputs) {
      for (const format of formats) {
        const route = routes[format];
        if (!outputs[format]?.checked || !people.size || !route?.key ||
          (!hasPoint(route.walk?.sofa) && !hasPoint(route.walk?.tv))) {
          plans.delete(format);
          continue;
        }
        let plan = plans.get(format);
        if (plan?.key !== route.key || plan.walk !== route.walk) {
          plan = { key: route.key, walk: route.walk, next: pause(now) };
          plans.set(format, plan);
        }
        if (plan.outing && (now >= plan.outing.start + outingDuration ||
          people.get(plan.outing.person.id) !== plan.outing.person)) {
          plan.outing = undefined;
          plan.next = pause(now);
        }
        if (plan.outing || now < plan.next) continue;
        const visitors = [...people.values()];
        const points = ['sofa', 'tv'].filter(kind => hasPoint(route.walk[kind]));
        plan.outing = {
          person: visitors[Math.floor(random() * visitors.length)],
          kind: points[Math.floor(random() * points.length)],
          start: now
        };
      }
    },
    current(format, key) {
      const plan = plans.get(format);
      return plan?.key === key ? plan?.outing : undefined;
    }
  };
}

export function outingPose(elapsed, initialX, walkX, floor, approachX, pointX, pointY, jumpHeight) {
  if (elapsed < 900) {
    return { x: mix(initialX, approachX, ease(clamp(elapsed / 900, 0, 1))), y: floor };
  }
  if (elapsed < 1500) {
    const t = (elapsed - 900) / 600;
    return { x: mix(approachX, pointX, ease(t)), y: mix(floor, pointY, ease(t)) - Math.sin(t * Math.PI) * jumpHeight };
  }
  if (elapsed < 3900) return { x: pointX, y: pointY, resting: true };
  if (elapsed < 4500) {
    const t = (elapsed - 3900) / 600;
    return { x: mix(pointX, approachX, ease(t)), y: mix(pointY, floor, ease(t)) - Math.sin(t * Math.PI) * jumpHeight };
  }
  return { x: mix(approachX, walkX, ease(clamp((elapsed - 4500) / 900, 0, 1))), y: floor };
}

export function createVisitors(loadPhoto) {
  const people = new Map();
  const roseEvents = new Set();
  let room;
  function remove(person) {
    people.delete(person.id);
    person.photo?.close();
  }
  function clear() {
    for (const person of people.values()) remove(person);
  }
  function enter(next) {
    if (room !== next) {
      clear();
      roseEvents.clear();
    }
    room = next;
  }
  async function fetchPhoto(person, url) {
    if (!loadPhoto || !url || person.photoRequested) return;
    person.photoRequested = true;
    try {
      const photo = await loadPhoto(url);
      if (people.get(person.id) === person) person.photo = photo;
      else photo.close();
    } catch {
      // Keep the generic face if the photo is unavailable.
    }
  }
  function visit({ senderId, name, room: next, photo }, now) {
    if (!senderId || !next) return;
    enter(next);
    const previous = people.get(senderId);
    if (previous) {
      previous.last = now;
      void fetchPhoto(previous, photo);
      return;
    }
    let slot = 0;
    if (people.size === capacity) {
      // Keep each arrival visible for at least five seconds during bursts.
      let oldest;
      for (const person of people.values()) if (!oldest || person.last < oldest.last) oldest = person;
      if (now - oldest.last < 5000) return;
      slot = oldest.slot;
      remove(oldest);
    } else {
      const occupied = new Set(Array.from(people.values(), item => item.slot));
      while (occupied.has(slot)) slot++;
    }
    const label = filteredSpeech(String(name || '').slice(0, 48)) || '';
    const person = { id: senderId, label: label.slice(0, 10), slot, born: now, last: now };
    people.set(senderId, person);
    void fetchPhoto(person, photo);
  }
  function tick(now) {
    for (const person of people.values()) if (now - person.last >= 90000) remove(person);
  }
  function gift(item, now) {
    if (!room || item.room !== room || item.type !== 'tiktok' || item.giftId !== roseGiftId ||
      item.streak !== true ||
      item.attributionAmbiguous || typeof item.senderId !== 'string' || !/^[1-9]\d{0,79}$/.test(item.senderId) ||
      typeof item.eventId !== 'string' || !item.eventId || roseEvents.has(item.eventId)) return;
    roseEvents.add(item.eventId);
    if (roseEvents.size > 4096) roseEvents.delete(roseEvents.values().next().value);
    if (!people.has(item.senderId) && people.size >= capacity) return;
    visit(item, now);
    people.get(item.senderId).bouquetUntil = now + bouquetDuration;
  }
  return { people, visit, gift, tick, enter, clear };
}

function walker(ctx, person, x, y, unit, now, direction, names, resting) {
  const { slot, born, label, photo } = person;
  const phase = now * .011 + slot * 1.7;
  const step = resting ? 0 : Math.sin(phase);
  const age = Math.max(0, now - born);
  const bounce = Math.abs(step) * .13 + Math.max(0, 1 - age / 650) * Math.abs(Math.sin(age / 135)) * .30;
  const ink = '#172039';
  function oval(cx, cy, rx, ry, color, outline = false) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    if (outline) ctx.stroke();
  }
  function limb(fromX, fromY, jointX, jointY, toX, toY) {
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(jointX, jointY);
    ctx.lineTo(toX, toY);
    ctx.lineWidth = .21;
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.lineWidth = .10;
    ctx.strokeStyle = '#faf8ed';
    ctx.stroke();
  }
  ctx.save();
  try {
    ctx.translate(x, y);
    ctx.scale(unit, unit);
    ctx.strokeStyle = ink;
    ctx.lineWidth = .085;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    oval(0, 0, .9, .14, 'rgba(9,16,31,.36)');
    if (names && label) {
      ctx.fillStyle = '#12172ee6';
      ctx.beginPath();
      ctx.roundRect(-1.47, -3.35 - bounce, 2.94, .76, .30);
      ctx.fill();
      ctx.fillStyle = 'white';
      ctx.font = 'bold 16px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.save();
      try {
        ctx.scale(.044, .044);
        ctx.fillText(label, 0, (-2.97 - bounce) / .044, 60);
      } finally { ctx.restore(); }
    }
    const bodyY = (resting === 'sofa' ? -1.39 : -1.64) - bounce;
    for (const side of [-1, 1]) {
      const swing = side * step * direction;
      const footX = side * .40 + swing * .20;
      const footY = -.12 - (resting ? 0 : Math.max(0, side * Math.cos(phase)) * .26);
      limb(side * .39, bodyY + .61, footX - swing * .09, footY - .33, footX, footY);
      const handX = side * 1.15 - swing * .11;
      const handY = bodyY + (resting === 'tv' ? -.18 : .31) + swing * .27;
      limb(side * .72, bodyY - .04, side * 1.04, bodyY + .20, handX, handY);
      ctx.strokeStyle = ink;
      ctx.lineWidth = .085;
      oval(footX + direction * .07, footY, .23, .13, '#faf8ed', true);
      oval(handX, handY, .13, .13, '#faf8ed', true);
      if (side === direction && now < person.bouquetUntil) {
        const blooms = [[-.30, -.69], [0, -.88], [.30, -.69]];
        ctx.save();
        try {
          ctx.translate(handX, handY);
          ctx.scale(direction, 1);
          ctx.translate(.17, 0);
          ctx.beginPath();
          for (const [x, y] of blooms) {
            ctx.moveTo(-.17, 0);
            ctx.lineTo(x, y);
          }
          ctx.strokeStyle = '#317447';
          ctx.lineWidth = .13;
          ctx.stroke();
          oval(-.17, -.31, .18, .08, '#68ba66');
          ctx.strokeStyle = ink;
          ctx.lineWidth = .055;
          for (const [x, y] of blooms) {
            oval(x, y, .22, .20, '#d81b52', true);
            oval(x - .04, y - .045, .085, .057, '#ff87a5');
          }
        } finally { ctx.restore(); }
      }
    }
    ctx.translate(0, bodyY);
    ctx.rotate(step * .06);
    const body = colors[slot];
    oval(0, 0, .93, .93, body, true);
    if (photo) {
      const size = Math.min(photo.width, photo.height);
      const radius = .79;
      ctx.save();
      try {
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(photo, (photo.width - size) / 2, (photo.height - size) / 2, size, size,
          -radius, -radius, radius * 2, radius * 2);
        return;
      } catch {
        // A bitmap that cannot be drawn should leave the generic face visible.
      } finally { ctx.restore(); }
    }
    ctx.scale(direction, 1);
    oval(-.39, -.52, .21, .095, '#ffffff80');
    for (const side of [-1,1]) {
      oval(.13 + side * .33, -.08, .09, (now + slot * 450) % 3600 < 130 ? .025 : .16, ink);
      oval(.12 + side * .54, .16, .14, .075, '#ff596b99');
    }
    ctx.beginPath();
    ctx.arc(.14, .13, .17, .12, Math.PI - .12);
    ctx.stroke();
  } finally { ctx.restore(); }
}

function trackPosition(time, width, unit, count, index) {
  const drift = Math.sin(time / 2100) * (width - (count - 1) * unit * 3.25 - 4.1 * unit) / 2;
  return width / 2 + drift + (index - (count - 1) / 2) * unit * 3.25;
}

export function paintVisitors(ctx, people, now, names, x, y, w, h, walk, outing) {
  if (!people.size || w < 24 || h < 6) return;
  const left = walk ? w * walk.start : 0;
  const width = walk ? w * (walk.end - walk.start) : w;
  const unit = Math.min(width / 24, (walk ? h * .19 : h) / 4.3);
  if (unit < .65) return;
  const floor = walk ? clamp(h * walk.floor, 4.3 * unit, h) : h;
  const direction = Math.cos(now / 2100) >= 0 ? 1 : -1;
  let index = 0;
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    for (const person of people.values()) {
      const position = left + trackPosition(now, width, unit, people.size, index);
      let pose = { x: position, y: floor };
      let facing = direction;
      if (outing?.person === person && hasPoint(walk?.[outing.kind])) {
        const point = walk[outing.kind];
        const pointX = clamp(point.x * w, unit * 2.05, w - unit * 2.05);
        const pointY = clamp(point.y * h, unit * 4.3, h);
        const approach = clamp(pointX, left + unit * 2.05, left + width - unit * 2.05);
        const initial = left + trackPosition(outing.start, width, unit, people.size, index);
        const elapsed = now - outing.start;
        const jumpHeight = clamp(Math.min(floor, pointY) - unit * 4.3, 0, unit * .8);
        pose = outingPose(elapsed, initial, position, floor, approach, pointX, pointY, jumpHeight);
        facing = elapsed < 1500 ? Math.sign(pointX - initial) || direction :
          Math.sign(position - pointX) || direction;
      }
      walker(ctx, person, x + pose.x, y + pose.y - unit * .45, unit, now, facing, names,
        pose.resting && outing.kind);
      index++;
    }
  } finally { ctx.restore(); }
}

export function createPlaza({ loadPhoto } = {}) {
  const panel = document.querySelector('#avatar-plaza');
  const canvas = panel.querySelector('canvas');
  const demo = panel.querySelector('#plaza-demo');
  const status = panel.querySelector('#plaza-status');
  const names = panel.querySelector('#plaza-names');
  const outputs = { vertical: panel.querySelector('#plaza-v'), horizontal: panel.querySelector('#plaza-h') };
  const live = createVisitors(loadPhoto), sample = createVisitors();
  const outings = createPlazaOutings();
  let now = 0, state = 'disconnected', previous = '';
  const enabled = () => outputs.vertical.checked || outputs.horizontal.checked;
  function refresh() {
    const text = !enabled() ? 'Fuera de programa' : state === 'connected'
      ? live.people.size + ' de 6 visitantes · 90 s por visita'
      : state === 'retry' ? 'Reconectando…' : 'Conecta TikTok en modo directo';
    if (previous !== text) status.textContent = previous = text;
  }
  for (const input of Object.values(outputs)) input.onchange = () => {
    if (!enabled()) live.clear();
    refresh();
  };
  panel.querySelector('#plaza-clear').onclick = () => { live.clear(); refresh(); };
  demo.onclick = () => {
    canvas.hidden = !canvas.hidden;
    demo.setAttribute('aria-expanded', String(!canvas.hidden));
    demo.textContent = canvas.hidden ? 'Prueba privada' : 'Cerrar prueba';
    sample.clear();
    if (canvas.hidden) return;
    ['Luna','Teo','Mía','Sol','Leo','Nina'].forEach(name =>
      sample.visit({ room: 'demo', senderId: name, name }, performance.now()));
  };
  refresh();
  return {
    connection(next, room) {
      state = next;
      if (next === 'disconnected') live.clear();
      if (next === 'connected' && room) live.enter(room);
      refresh();
    },
    visit(item) { if (enabled()) live.visit(item, performance.now()); },
    gift(item) { if (enabled() && state === 'connected') live.gift(item, performance.now()); },
    tick(time, routes = {}) {
      now = time;
      if (live.people.size) { live.tick(now); refresh(); }
      const activeRoutes = typeof routes === 'function' ? (live.people.size ? routes() : {}) : routes;
      outings.tick(now, live.people, activeRoutes, outputs);
      if (!canvas.hidden && panel.open && panel.closest('#avatar-controls').open) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        paintVisitors(ctx, sample.people, now, names.checked, 0, 0, canvas.width, canvas.height);
      }
    },
    draw(ctx, target, box, format, key) {
      if (!outputs[format]?.checked || !live.people.size) return;
      const x = Math.max(0, box.x), y = Math.max(0, box.y);
      const w = Math.min(100, box.x + box.w) - x, h = Math.min(100, box.y + box.h) - y;
      if (box.plazaWalk) {
        paintVisitors(ctx, live.people, now, names.checked, x * target.width / 100,
          y * target.height / 100, w * target.width / 100, h * target.height / 100, box.plazaWalk,
          outings.current(format, key));
        return;
      }
      // Without a custom walk, reserve the upper part of Avatar Capture for the host.
      const band = h * .19;
      paintVisitors(ctx, live.people, now, names.checked, x * target.width / 100,
        (y + h - band) * target.height / 100, w * target.width / 100, band * target.height / 100);
    }
  };
}
