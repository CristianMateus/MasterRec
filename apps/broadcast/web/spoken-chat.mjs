import { fitText } from './chat-widget.mjs';

const font = ' "Segoe UI", sans-serif';
const rowHeight = 118;

function card(item, width) {
  const canvas = new OffscreenCanvas(width, rowHeight);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#111b20f5';
  ctx.beginPath();
  ctx.roundRect(0, 0, width, canvas.height, 20);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(52, 59, 38, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#244a45';
  ctx.fillRect(14, 21, 76, 76);
  const photo = item.photo;
  if (photo) {
    const size = Math.min(photo.width, photo.height);
    ctx.drawImage(photo, (photo.width - size) / 2, (photo.height - size) / 2, size, size, 14, 21, 76, 76);
  } else {
    ctx.font = '700 32px' + font;
    ctx.fillStyle = '#a8f2d9';
    ctx.textAlign = 'center';
    ctx.fillText(Array.from(item.name).slice(0, 2).join('').toUpperCase(), 52, 70, 66);
  }
  ctx.restore();

  const available = width - 120;
  ctx.font = '600 42px' + font;
  const wrap = ctx.measureText(item.text).width > available;
  ctx.fillStyle = '#a8f2d9';
  ctx.font = (wrap ? '700 29px' : '700 34px') + font;
  ctx.fillText(fitText(ctx, item.name, available), 104, wrap ? 32 : 44);
  ctx.fillStyle = '#f7faf9';
  if (!wrap) {
    ctx.font = '600 42px' + font;
    ctx.fillText(item.text, 104, 94);
  } else {
    ctx.font = '600 32px' + font;
    const first = fitText(ctx, item.text, available);
    if (first === item.text) ctx.fillText(first, 104, 81);
    else {
      const split = first.lastIndexOf(' ');
      const end = split > 0 ? split : first.length - 1;
      ctx.fillText(item.text.slice(0, end), 104, 69);
      ctx.fillText(fitText(ctx, item.text.slice(end).trimStart(), available), 104, 105);
    }
  }
  return canvas;
}

export function createSpokenChat(request) {
  const messages = [];

  return {
    push(item, text) {
      const entry = { name: item.name, text, cards: new Map() };
      messages.unshift(entry);
      if (messages.length > 5) messages.pop().photo?.close();
      if (!item.photo || !['kick', 'tiktok'].includes(item.type)) return;
      void request('follower-photo', 'POST', { url: item.photo, platform: item.type }).then(createImageBitmap).then(photo => {
        if (!messages.includes(entry)) return photo.close();
        entry.photo = photo;
        entry.cards.clear();
      }).catch(() => {});
    },
    draw(ctx, x, y, w, h, history = 1) {
      if (!messages.length || w <= 0 || h <= 0) return;
      const count = Number.isInteger(history) ? 1 + Math.max(0, Math.min(4, history)) : 2;
      const step = rowHeight + 8;
      const scale = Math.min(w / 440, h / (step * count - 8));
      const width = Math.min(1600, Math.round(w / scale));
      function drawRow(entry, top) {
        // Cache both output formats without retaining every intermediate resize.
        if (!entry.cards.has(width)) {
          if (entry.cards.size >= 4) entry.cards.delete(entry.cards.keys().next().value);
          entry.cards.set(width, card(entry, width));
        }
        ctx.drawImage(entry.cards.get(width), x, top, Math.min(w, width * scale), rowHeight * scale);
      }
      for (let i = 0; i < Math.min(count, messages.length); i++) drawRow(messages[i], y + i * step * scale);
    }
  };
}
