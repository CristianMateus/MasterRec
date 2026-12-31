import { fitText, platformIcon } from './chat-widget.mjs';
import { dancerFrame, dancerTheme } from './alert-dancers.mjs';

const width = 640;
const height = 148;
const lifetime = 5500;
const labels = { kick: 'Kick', tiktok: 'TikTok' };

function circle(context, x, y, radius, color) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  if (color) {
    context.fillStyle = color;
    context.fill();
  }
}

function drawAvatar(context, item, accent, photo, initials) {
  context.save();
  circle(context, 76, 74, 52, accent);
  circle(context, 76, 74, 48, '#272b32');
  context.clip();
  if (photo) {
    const side = Math.min(photo.width, photo.height);
    context.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, 28, 26, 96, 96);
  } else if (item.demo && !initials) {
    context.fillStyle = item.type === 'kick' ? '#2c4e3d' : '#544158';
    context.fillRect(28, 26, 96, 96);
    circle(context, 76, 122, 33, '#ebe1c9');
    circle(context, 76, 66, 24, '#222129');
    circle(context, 76, 72, 18, '#d09a77');
    context.fillStyle = '#272734';
    context.fillRect(60, 67, 32, 6);
  } else {
    context.font = '700 34px "Segoe UI", sans-serif';
    context.textAlign = 'center';
    context.fillStyle = accent;
    context.fillText(Array.from(item.name).slice(0, 2).join('').toUpperCase(), 76, 74, 76);
  }
  context.restore();
}

function makeCard(item, photo, initials) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  const [accent, icon] = platformIcon(item.type);
  context.textBaseline = 'middle';
  if (item.giftName) {
    const gradient = context.createLinearGradient(16, 0, 624, 148);
    gradient.addColorStop(0, '#44234c');
    gradient.addColorStop(1, '#171429');
    context.fillStyle = gradient;
  } else context.fillStyle = '#131418f2';
  context.beginPath();
  context.roundRect(16, 16, width - 32, height - 32, 18);
  context.fill();
  if (item.giftName) {
    drawAvatar(context, item, '#ffcf80', photo, initials);
    context.fillStyle = '#ffcf80';
    context.font = '700 21px "Segoe UI", sans-serif';
    context.fillText(fitText(context, (item.demo ? 'PRUEBA · ' : '✦  ') + item.giftName, 335), 148, 50);
    context.fillStyle = '#fff7fc';
    context.font = '700 36px "Segoe UI", sans-serif';
    context.fillText(fitText(context, item.name, 335), 148, 90);
    context.fillStyle = '#ffcf80';
    context.beginPath();
    context.roundRect(494, 42, 108, 64, 22);
    context.fill();
    context.fillStyle = '#311733';
    context.textAlign = 'center';
    context.fillText('×' + (item.count ?? '?'), 548, 74, 88);
    return canvas;
  }
  context.fillStyle = accent;
  context.beginPath();
  context.roundRect(142, 109, 462, 3, 1.5);
  context.fill();
  drawAvatar(context, item, accent, photo);

  context.fillStyle = '#aeb5be';
  context.font = '700 18px "Segoe UI", sans-serif';
  context.fillText(item.demo ? 'PRUEBA · NUEVO SEGUIDOR' : 'NUEVO SEGUIDOR', 142, 46);
  context.fillStyle = '#f9fafb';
  context.font = '700 35px "Segoe UI", sans-serif';
  context.fillText(fitText(context, item.name, 395), 142, 81);
  context.fillStyle = accent;
  context.translate(560, 51);
  context.scale(1.45, 1.45);
  context.fill(icon);
  return canvas;
}

export async function loadRemoteAvatar(request, url, platform) {
  const blob = await request('follower-photo', 'POST', { url, platform });
  return createImageBitmap(blob);
}

async function loadPhoto(item, request) {
  const inline = /^data:(image\/(?:png|jpeg|webp|gif|avif));base64,([\w+/=]+)$/i.exec(item.photo);
  const bitmap = inline
    ? await createImageBitmap(new Blob([Uint8Array.from(atob(inline[2]), char => char.charCodeAt(0))], { type: inline[1] }))
    : await loadRemoteAvatar(request, item.photo, item.type);
  try { item.card = makeCard(item, bitmap); }
  finally { bitmap.close(); }
}

export function alertFormats(kind, layouts, sources, isPresent, included) {
  const formats = [];
  for (const [format, layout] of layouts) {
    const visible = layout.program
      ? layout.program.layers.some(({ source, box }) => source.kind === kind && box.visible && box.included !== false)
      : isPresent(format) && sources.some(source => source.kind === kind &&
        included(source, format) && source.boxes[format].visible);
    if (visible) formats.push(format);
  }
  return formats;
}

export function createFollowerAlerts({ request, gifts = false }) {
  const select = document.querySelector('#follower-platform');
  const status = document.querySelector(gifts ? '#gift-status' : '#follower-status');
  const queue = [];
  const seen = new Map();
  let active;
  let sample;
  let frameTime = 0;

  if (!gifts) document.querySelector('#follower-test').addEventListener('click', () => {
    const type = select.value;
    sample = { type, name: 'Seguidor de prueba', demo: true, start: performance.now() };
    status.textContent = `Prueba de ${labels[type]} enviada a la vista previa.`;
  });

  return {
    sample(item) {
      sample = { ...item, demo: true, start: performance.now() };
      status.textContent = 'Prueba privada · ' + item.giftName + ' ×' + item.count;
    },
    tick(now) {
      frameTime = now;
      if (sample && now - sample.start >= lifetime) sample = undefined;
      if (active && now - active.start < lifetime) return;
      active = undefined;
      while (queue.length) {
        const next = queue.shift();
        if (now - next.received > 45000) continue;
        active = { ...next, start: now };
        return true;
      }
    },
    push(item) {
      const now = performance.now();
      while (queue.length && now - queue[0].received > 45000) queue.shift();
      if (!gifts) {
        const key = item.followKey ?? (item.type + ':' + item.name.normalize('NFKC').trim().toLowerCase());
        if (seen.get(key) > now) return false;
        if (seen.size >= 160) seen.delete(seen.keys().next().value);
        seen.set(key, now + 60000);
      }
      if (queue.length >= 10) {
        status.textContent = 'Cola visual llena. Se omitió la tarjeta más reciente.';
      } else {
        queue.push({ ...item, received: now });
        const label = gifts ? 'Regalo de TikTok' : 'Nuevo seguidor de ' + labels[item.type];
        status.textContent = label + ' · ' + queue.length + ' en cola.';
      }
      return true;
    },
    reset() {
      active = sample = undefined;
      if (gifts) status.textContent = '';
      queue.length = 0;
      seen.clear();
    },
    draw(context, x, y, w, h, { preview }, initials = false, dancerSize = 96) {
      const item = preview && sample ? sample : active;
      if (!item || w <= 0 || h <= 0) return;
      const elapsed = frameTime - item.start;
      if (elapsed <= 0 || elapsed >= lifetime) return;
      if (initials) {
        item.initialsCard ??= makeCard(item, undefined, true);
      } else if (!item.card) {
        item.card = makeCard(item);
        if (item.photo) void loadPhoto(item, request).catch(() => {});
      }
      const opacity = Math.min(1, elapsed / 220, (lifetime - elapsed) / 300);
      const size = [0, 64, 96, 128].includes(dancerSize) ? dancerSize : 96;
      // Feet sit on the upper border, inside the card's transparent 16px margin.
      const extra = size ? size - 16 : 0;
      const scale = Math.min(w / width, h / (height + extra));
      const top = y + (h - (height + extra) * scale) / 2;
      context.save();
      try {
        context.globalAlpha *= opacity;
        context.drawImage(initials ? item.initialsCard : item.card, x + (w - width * scale) / 2,
          top + extra * scale, width * scale, height * scale);
        if (size) {
          item.theme ??= dancerTheme(item);
          context.imageSmoothingEnabled = false;
          context.drawImage(dancerFrame(item.theme, elapsed), x + (w - size * scale) / 2, top, size * scale, size * scale);
        }
      } finally { context.restore(); }
    }
  };
}
