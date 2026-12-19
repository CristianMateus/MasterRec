import { platformIcon } from './chat-widget.mjs';

export function handleText(value) {
  const name = value.trim().replace(/^@+/, '').trim();
  return name ? '@' + name : '';
}

export function drawHandle(ctx, platform, text, x, y, w, h) {
  if (!text || w <= 0 || h <= 0) return;
  const [color, icon] = platformIcon(platform || 'kick');
  if (!icon) return;
  const height = Math.min(h, w * .75);
  const width = Math.min(w, height * 3.5);
  ctx.save();
  try {
    ctx.translate(x + w / 2, y + h / 2);
    ctx.beginPath();
    ctx.roundRect(-width / 2, -height / 2, width, height, height * .15);
    ctx.fillStyle = 'rgba(10,14,18,.92)';
    ctx.fill();
    ctx.fillStyle = color;
    const size = height * .43;
    const line = Math.min(width * .17, height * .45);
    for (const side of [-1, 1]) {
      ctx.fillRect(side * height * .33, -height * .18, side * line, height * .018);
    }
    ctx.save();
    try {
      ctx.translate(-size / 2, -height * .395);
      ctx.scale(size / 24, size / 24);
      ctx.fill(icon);
    } finally { ctx.restore(); }
    ctx.font = 'bold ' + height * .245 + 'px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(text, 0, height * .235, width * .87);
  } finally { ctx.restore(); }
}
