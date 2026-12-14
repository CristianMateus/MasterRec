const cache = new WeakMap();
const font = size => `700 ${size}px system-ui`;

export function fitTitle(ctx, text, width, height) {
  const paragraphs = text.split(/\r?\n/);
  let low = 0, high = Math.min(height * .6, width / 8);
  let result;
  for (let i = 0; i < 12; i++) {
    const size = (low + high) / 2;
    ctx.font = font(size);
    const fits = value => ctx.measureText(value).width <= width;
    const lines = [];
    for (const paragraph of paragraphs) {
      let line = '';
      for (const word of paragraph.trim().split(/\s+/)) {
        const next = line ? line + ' ' + word : word;
        if (fits(next)) { line = next; continue; }
        if (line) lines.push(line);
        line = '';
        for (const character of word) {
          if (line && !fits(line + character)) {
            lines.push(line);
            line = '';
          }
          line += character;
        }
      }
      lines.push(line);
    }
    if (lines.length * size * 1.25 <= height && lines.every(fits)) {
      result = { size, lines };
      low = size;
    } else high = size;
  }
  return result;
}

export function drawTitle(ctx, source, box, text, x, y, w, h) {
  ctx.save();
  try {
    const outline = box.titleStyle === 'outline';
    if (!outline) {
      ctx.fillStyle = box.titleStyle === 'dark' ? 'rgba(0,0,0,.84)' : '#173e33';
      ctx.fillRect(x, y, w, h);
    }
    if (!text.trim()) return;
    let entries = cache.get(source);
    if (!entries) cache.set(source, entries = []);
    let entry = entries.find(item => item.text === text && item.w === w && item.h === h);
    if (!entry) {
      entry = { text, w, h, layout: fitTitle(ctx, text, w * .92, h * .88) };
      entries.unshift(entry);
      entries.length = Math.min(entries.length, 4);
    }
    if (!entry.layout) return;
    const { size, lines } = entry.layout;
    ctx.font = font(size);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#090d10';
    ctx.lineWidth = size * .13;
    ctx.lineJoin = 'round';
    ctx.textBaseline = 'middle';
    ctx.textAlign = box.titleAlign ?? 'left';
    const left = x + w * (ctx.textAlign === 'center' ? .5 : ctx.textAlign === 'right' ? .96 : .04);
    lines.forEach((line, index) => {
      const top = y + h / 2 + (index - (lines.length - 1) / 2) * size * 1.25;
      if (outline) ctx.strokeText(line, left, top);
      ctx.fillText(line, left, top);
    });
  } finally { ctx.restore(); }
}
