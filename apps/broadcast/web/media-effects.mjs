const masks = new Map();

function maskFor(feather) {
  let mask = masks.get(feather);
  if (mask) return mask;
  if (masks.size >= 12) masks.delete(masks.keys().next().value);
  mask = new OffscreenCanvas(512, 512);
  const context = mask.getContext('2d');
  const gradient = context.createRadialGradient(256, 256, 256 * (1 - feather / 100), 256, 256, 256);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(1, '#fff0');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 512, 512);
  masks.set(feather, mask);
  return mask;
}

const surfaces = new WeakMap();

export function drawMediaEffects(context, media, crop, destination, visible, effects, frame) {
  if (visible.w <= 0 || visible.h <= 0) return;
  if (!effects?.circle) {
    context.drawImage(media, ...crop, ...destination);
    if (frame) context.drawImage(frame, visible.x, visible.y, visible.w, visible.h);
    return;
  }

  const side = Math.min(visible.w, visible.h);
  const x = visible.x + (visible.w - side) / 2;
  const y = visible.y + (visible.h - side) / 2;
  const feather = Math.min(45, Math.max(0, Math.round(effects.feather ?? 16)));
  if (!feather) {
    context.save();
    context.beginPath();
    context.arc(x + side / 2, y + side / 2, side / 2, 0, 2 * Math.PI);
    context.clip();
    context.drawImage(media, ...crop, ...destination);
    context.restore();
  } else {
    // Composite only the square that will appear on the output. A soft mask must leave underlying layers intact.
    const size = Math.max(1, Math.min(2048, Math.round(side)));
    let surface = surfaces.get(effects);
    if (!surface) {
      const canvas = new OffscreenCanvas(size, size);
      surface = { canvas, context: canvas.getContext('2d') };
      surfaces.set(effects, surface);
    }
    const { canvas: scratch, context: scratchContext } = surface;
    if (scratch.width !== size) {
      scratch.width = scratch.height = size;
    }
    const [sx, sy, sw, sh] = crop;
    const [dx, dy, dw, dh] = destination;
    scratchContext.globalCompositeOperation = 'copy';
    scratchContext.drawImage(media, sx + (x - dx) * sw / dw, sy + (y - dy) * sh / dh,
      side * sw / dw, side * sh / dh, 0, 0, size, size);
    scratchContext.globalCompositeOperation = 'destination-in';
    scratchContext.drawImage(maskFor(feather), 0, 0, size, size);
    context.drawImage(scratch, x, y, side, side);
  }
  if (frame) context.drawImage(frame, x, y, side, side);
}
