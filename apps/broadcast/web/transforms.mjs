export const emptyCrop = () => ({ left: 0, right: 0, top: 0, bottom: 0 });

const geometry = ({ x, y, w, h }) => ({ x, y, w, h });
const limit = (value, min, max) => Math.max(min, Math.min(value, max));
const minimumCropSize = 1;

function cropped(raw, crop) {
  return {
    x: raw.x + raw.w * crop.left / 100,
    y: raw.y + raw.h * crop.top / 100,
    w: raw.w * (100 - crop.left - crop.right) / 100,
    h: raw.h * (100 - crop.top - crop.bottom) / 100
  };
}

export function sourcePlacement(box, canvas, media) {
  if (!media) return null;
  const width = media.videoWidth || media.naturalWidth;
  const height = media.videoHeight || media.naturalHeight;
  if (!(width && height)) return null;
  let raw;
  if (box.content) {
    raw = { x: box.x + box.content.x * box.w, y: box.y + box.content.y * box.h,
      w: box.content.w * box.w, h: box.content.h * box.h };
  } else {
    const crop = box.crop;
    const sx = canvas.width / 100;
    const sy = canvas.height / 100;
    const remainingWidth = (100 - crop.left - crop.right) / 100;
    const remainingHeight = (100 - crop.top - crop.bottom) / 100;
    const scale = (box.fit === 'cover' ? Math.max : Math.min)(box.w * sx / (width * remainingWidth), box.h * sy / (height * remainingHeight));
    const w = box.fit === 'stretch' ? box.w / remainingWidth : width * scale / sx;
    const h = box.fit === 'stretch' ? box.h / remainingHeight : height * scale / sy;
    raw = { x: box.x + (box.w - w * remainingWidth) / 2 - w * crop.left / 100,
      y: box.y + (box.h - h * remainingHeight) / 2 - h * crop.top / 100, w, h };
  }
  const area = cropped(raw, box.crop);
  const x = Math.max(area.x, box.x);
  const y = Math.max(area.y, box.y);
  const visible = { x, y, w: Math.max(0, Math.min(area.x + area.w, box.x + box.w) - x),
    h: Math.max(0, Math.min(area.y + area.h, box.y + box.h) - y) };
  return { raw, area, visible };
}

function setCrop(box, raw, crop) {
  const frame = cropped(raw, crop);
  Object.assign(box, frame, { crop, content: { x: (raw.x - frame.x) / frame.w, y: (raw.y - frame.y) / frame.h,
    w: raw.w / frame.w, h: raw.h / frame.h } });
}

export function trimByDrag(box, placement, handle, dx, dy) {
  const { raw, visible } = placement;
  const minW = Math.min(visible.w, raw.w * minimumCropSize / 100);
  const minH = Math.min(visible.h, raw.h * minimumCropSize / 100);
  const startRight = visible.x + visible.w;
  const startBottom = visible.y + visible.h;
  const left = handle.includes('w') ? limit(visible.x + dx, raw.x, startRight - minW) : visible.x;
  const right = handle.includes('e') ? limit(startRight + dx, left + minW, raw.x + raw.w) : startRight;
  const top = handle.includes('n') ? limit(visible.y + dy, raw.y, startBottom - minH) : visible.y;
  const bottom = handle.includes('s') ? limit(startBottom + dy, top + minH, raw.y + raw.h) : startBottom;
  if (right - left <= 0 || bottom - top <= 0) return;
  setCrop(box, raw, {
    left: Math.max(0, (left - raw.x) * 100 / raw.w), right: Math.max(0, (raw.x + raw.w - right) * 100 / raw.w),
    top: Math.max(0, (top - raw.y) * 100 / raw.h), bottom: Math.max(0, (raw.y + raw.h - bottom) * 100 / raw.h)
  });
}

export function trimByValue(box, placement, edge, amount) {
  const other = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[edge];
  const crop = { ...box.crop, [edge]: limit(amount, 0, 100 - minimumCropSize - box.crop[other]) };
  if (placement) setCrop(box, placement.raw, crop);
  else box.crop = crop;
}

export function resetCrop(box, placement) {
  if (box.content && placement) Object.assign(box, geometry(placement.raw));
  delete box.content;
  box.crop = emptyCrop();
}

// Anchor the opposite edge of the actual picture, excluding letterbox space.
export function resizePicture(box, start, handle, dx, dy, placement, bounds, stretch) {
  if (!placement || start.fit !== 'contain' || !placement.visible.w || !placement.visible.h) {
    return resizeBox(box, start, handle, dx, dy, stretch ? placement : null);
  }
  const { x, y, w, h } = placement.visible;
  if (stretch) return resizeBox(box, { ...start, x, y, w, h }, handle, dx, dy, placement);
  const horizontal = handle.includes('w') || handle.includes('e');
  const vertical = handle.includes('n') || handle.includes('s');
  const vx = horizontal ? w * bounds.width * (handle.includes('w') ? -1 : 1) : 0;
  const vy = vertical ? h * bounds.height * (handle.includes('n') ? -1 : 1) : 0;
  const scale = Math.max(Math.min(1, 1 / w, 1 / h),
    1 + (vx * dx * bounds.width + vy * dy * bounds.height) / (vx * vx + vy * vy));
  box.w = w * scale;
  box.h = h * scale;
  box.x = x + (w - box.w) * (horizontal ? Number(handle.includes('w')) : .5);
  box.y = y + (h - box.h) * (vertical ? Number(handle.includes('n')) : .5);
  box.fit = start.fit;
  if (start.content) box.content = start.content;
  else delete box.content;
}

export function resizeBox(box, start, handle, dx, dy, stretchPlacement) {
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  const minW = Math.min(1, start.w);
  const minH = Math.min(1, start.h);
  box.x = handle.includes('w') ? Math.min(start.x + dx, right - minW) : start.x;
  box.y = handle.includes('n') ? Math.min(start.y + dy, bottom - minH) : start.y;
  box.w = handle.includes('e') ? Math.max(start.w + dx, minW) : right - box.x;
  box.h = handle.includes('s') ? Math.max(start.h + dy, minH) : bottom - box.y;
  box.fit = stretchPlacement ? 'stretch' : start.fit;
  if (stretchPlacement) {
    const { raw } = stretchPlacement;
    box.content = { x: (raw.x - start.x) / start.w, y: (raw.y - start.y) / start.h,
      w: raw.w / start.w, h: raw.h / start.h };
  } else if (start.fit === 'stretch' && start.content) {
    box.content = start.content;
  } else delete box.content;
}

export function nearestEdge(rect, x, y, display) {
  const dx = display.width / 100;
  const dy = display.height / 100;
  const distances = [['w', Math.abs(x - rect.x) * dx], ['e', Math.abs(x - rect.x - rect.w) * dx],
    ['n', Math.abs(y - rect.y) * dy], ['s', Math.abs(y - rect.y - rect.h) * dy]];
  return distances.reduce((best, edge) => edge[1] < best[1] ? edge : best)[0];
}

function snapAxis(start, size, pixels, held) {
  const matches = [{ guide: 0, shift: -start }, { guide: 50, shift: 50 - start - size / 2 },
    { guide: 100, shift: 100 - start - size }];
  const within = (match, threshold) => Math.abs(match.shift) * pixels / 100 <= threshold;
  const previous = matches.find(match => match.guide === held);
  if (previous && within(previous, 13)) return previous;
  const closest = matches.reduce((best, match) => Math.abs(match.shift) < Math.abs(best.shift) ? match : best);
  return within(closest, 7) ? closest : { guide: null, shift: 0 };
}

export function snapPlacement(rect, bounds, held) {
  return { x: snapAxis(rect.x, rect.w, bounds.width, held?.x.guide),
    y: snapAxis(rect.y, rect.h, bounds.height, held?.y.guide) };
}

// Both editors work from the geometry and canvas bounds captured at pointerdown.
export function dragPicture(drag, dx, dy, shift) {
  const { box, original, placement, bounds, x, y, handle } = drag;
  if (drag.kind === 'crop') {
    trimByDrag(box, placement, handle ?? nearestEdge(placement.visible, x, y, bounds), dx, dy);
  } else if (drag.kind === 'resize') {
    resizePicture(box, original, handle, dx, dy, placement, bounds, shift);
  } else {
    const visible = placement?.visible ?? original;
    const rect = { ...visible, x: visible.x + dx, y: visible.y + dy };
    const snap = drag.snap = snapPlacement(rect, bounds, drag.snap);
    box.x = original.x + dx + snap.x.shift;
    box.y = original.y + dy + snap.y.shift;
    rect.x += snap.x.shift;
    rect.y += snap.y.shift;
    return rect;
  }
}
