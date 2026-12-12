export const transitions = {
  cut: 'Corte directo', fade: 'Fundido', black: 'Fundido a negro', slide: 'Deslizamiento',
  wipe: 'Barrido', zoom: 'Zoom', smart: 'Movimiento inteligente', blur: 'Desenfoque',
  glitch: 'Glitch', stinger: 'Stinger WebM'
};
export const animations = {
  none: 'Ninguna', fade: 'Fundido', slide: 'Deslizar', pop: 'Rebote', zoom: 'Zoom',
  spin: 'Giro', pulse: 'Pulso', shake: 'Sacudida', swing: 'Balanceo', float: 'Flotar', flash: 'Destello'
};
export const clamp = value => Math.min(1, Math.max(0, value));
export const smooth = t => t * t * (3 - 2 * t);
export const progress = (now, start, duration) => clamp((now - start) / duration);

export function interpolateBox(from, to, t) {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const result = { ...to, crop: { ...to.crop } };
  if (from.content && to.content) {
    result.content = {};
    for (const key of ['x', 'y', 'w', 'h']) {
      result.content[key] = from.content[key] + (to.content[key] - from.content[key]) * t;
    }
  }
  for (const key of ['x', 'y', 'w', 'h']) result[key] = from[key] + (to[key] - from[key]) * t;
  for (const key of ['top', 'left', 'right', 'bottom']) {
    const a = from.crop[key];
    result.crop[key] = a + (to.crop[key] - a) * t;
  }
  return result;
}

// A held program belongs to its own scene. Never infer participation from canvas size.
export function participates(layout, scene) {
  return !layout.program && Boolean(scene?.outputs[layout.format]?.enabled);
}

export function withMotion(ctx, box, format, effect, paint) {
  const { kind, phase, t, strength = 1 } = effect;
  const emphasis = phase === 'emphasis';
  const envelope = Math.sin(Math.PI * t);
  const amount = emphasis ? envelope * strength : 1 - smooth(phase === 'out' ? 1 - t : t);
  const x = (box.x + box.w / 2) * ctx.canvas.width / 100;
  const y = (box.y + box.h / 2) * ctx.canvas.height / 100;
  ctx.save();
  try {
    ctx.translate(x, y);
    if (!emphasis) ctx.globalAlpha *= 1 - amount;
    if (kind === 'fade' && emphasis) ctx.globalAlpha *= 1 - .7 * amount;
    if (kind === 'slide') {
      const distance = (emphasis ? .12 : 1) * amount;
      if (format === 'horizontal') ctx.translate(ctx.canvas.width * distance, 0);
      else ctx.translate(0, ctx.canvas.height * distance);
    }
    if (kind === 'shake') ctx.translate(Math.sin(t * 10 * Math.PI) * amount * ctx.canvas.width * .022, 0);
    if (kind === 'float') ctx.translate(0, -amount * ctx.canvas.height * .05);
    if (kind === 'spin') ctx.rotate(2 * Math.PI * (emphasis ? smooth(t) : amount));
    if (kind === 'swing') ctx.rotate(.18 * amount * Math.sin(t * Math.PI * 4));
    if (kind === 'flash') ctx.filter = 'brightness(' + (1 + amount) + ')';
    let scale = 1;
    if (kind === 'zoom') scale += (emphasis ? .36 : -.65) * amount;
    if (kind === 'pop') scale += (emphasis ? .22 * amount : -.85 * amount) + .14 * envelope * Math.sin(t * Math.PI * 3);
    if (kind === 'pulse') scale += .18 * amount * Math.sin(Math.PI * t * 3);
    ctx.scale(scale, scale);
    ctx.translate(-x, -y);
    paint();
  } finally { ctx.restore(); }
}

export function composite(ctx, format, kind, t, previous, next, video, cut) {
  const { width: w, height: h } = ctx.canvas;
  const p = smooth(t);
  ctx.save();
  try {
    if (kind === 'stinger') {
      (t < cut ? previous : next)();
      if (video?.readyState >= 2) {
        const scale = Math.max(w / video.videoWidth, h / video.videoHeight);
        const vw = video.videoWidth * scale, vh = video.videoHeight * scale;
        ctx.drawImage(video, (w - vw) / 2, (h - vh) / 2, vw, vh);
      }
    } else if (kind === 'black') {
      (t < .5 ? previous : next)();
      ctx.fillStyle = 'black';
      ctx.globalAlpha = 1 - Math.abs(2 * p - 1);
      ctx.fillRect(0, 0, w, h);
    } else if (kind === 'slide') {
      const dx = format === 'horizontal' ? w : 0, dy = dx ? 0 : h;
      ctx.translate(-dx * p, -dy * p);
      previous();
      ctx.translate(dx, dy);
      next();
    } else if (kind === 'wipe') {
      previous();
      ctx.beginPath();
      ctx.rect(0, 0, format === 'horizontal' ? w * p : w, format === 'vertical' ? h * p : h);
      ctx.clip();
      next();
    } else if (kind === 'glitch' || kind === 'blur') {
      const intensity = Math.sin(Math.PI * t);
      if (kind === 'blur') ctx.filter = 'blur(' + intensity * 12 + 'px)';
      else {
        ctx.translate(w * .025 * Math.sin(t * 49) * intensity, 0);
        ctx.filter = 'contrast(' + (1 + intensity * 2) + ')';
      }
      (t < .5 ? previous : next)();
    } else {
      next();
      ctx.globalAlpha = 1 - p;
      if (kind === 'zoom') {
        ctx.translate(-w * p / 4, -h * p / 4);
        ctx.scale(1 + p / 2, 1 + p / 2);
      }
      previous();
    }
  } finally { ctx.restore(); }
}

export function titleCard(ctx, title, t) {
  const { width, height } = ctx.canvas;
  const size = Math.min(width, height);
  ctx.save();
  ctx.globalAlpha = smooth(clamp(Math.min(t, 1 - t) * 5));
  ctx.fillStyle = '#071c1df0';
  ctx.fillRect(0, (height - size * .32) / 2, width, size * .32);
  ctx.translate(width / 2, height / 2);
  ctx.fillStyle = '#83ebc4';
  ctx.fillRect(-size * .08, -size * .108, size * .16, size * .009);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 ' + size * .097 + 'px system-ui';
  ctx.fillText(title, 0, size * .01, width * .9);
  ctx.restore();
}
