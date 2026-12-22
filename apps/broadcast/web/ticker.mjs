// Distances in em keep the speed proportional when a scene is resized or animated.
export function distance(motion, now) {
  return motion.offset + (now - motion.start) * motion.velocity / 1000;
}

export function retime(previous, box, now) {
  const velocity = box.tickerPaused ? 0 : (box.tickerDirection === 'right' ? 1 : -1) * (box.tickerSpeed ?? 3);
  if (previous?.velocity === velocity) return previous;
  return { start: now, offset: previous ? distance(previous, now) : 0, velocity };
}

export function tickerLine(text) {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).join('   •   ');
}

const themes = {
  mint: ['#10392f', '#f4fff9', '#82e4bb'],
  red: ['#9c1731', '#fff', '#ffbfc7'],
  light: ['#f4f8fa', '#112631', '#16856a'],
  outline: [null, '#fff', '#82e4bb']
};

export function createTicker() {
  const scenes = new WeakMap();
  const measure = new OffscreenCanvas(1, 1).getContext('2d');
  measure.font = '700 32px system-ui';
  return {
    reset(scene) { scenes.delete(scene); },
    sync(scene, sources, now) {
      const previous = scenes.get(scene);
      const items = new Map();
      for (const source of sources) {
        if (source.kind !== 'ticker') continue;
        const text = source.text ?? '';
        let item = previous?.get(source.id);
        if (item?.text !== text) {
          const line = tickerLine(text);
          item = { text, line, width: measure.measureText(line).width };
        }
        for (const format of ['horizontal', 'vertical']) {
          item[format] = retime(item[format], source.boxes[format], now);
        }
        items.set(source.id, item);
      }
      scenes.set(scene, items);
    },
    draw(ctx, scene, id, format, box, now, x, y, w, h) {
      const item = scenes.get(scene)?.get(id);
      if (!item?.line || w <= 0 || h <= 0) return;
      const [background, foreground, accent] = themes[box.tickerTheme] ?? themes.mint;
      const scale = h / 56;
      const cycle = item.width + 96;
      const shift = distance(item[format], now) * 32;
      ctx.save();
      try {
        ctx.translate(x, y);
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.clip();
        if (background) {
          ctx.fillStyle = background;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = accent;
          ctx.fillRect(0, 0, w, h / 24);
        }
        ctx.scale(scale, scale);
        ctx.font = measure.font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#091410';
        ctx.lineWidth = 4;
        const first = ((shift % cycle) + cycle) % cycle - cycle + 12;
        for (let left = first; left < w / scale; left += cycle) {
          if (left + item.width > 0) {
            if (!background) ctx.strokeText(item.line, left, 28);
            ctx.fillStyle = foreground;
            ctx.fillText(item.line, left, 28);
          }
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(left + item.width + 48, 28, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      } finally { ctx.restore(); }
    }
  };
}
