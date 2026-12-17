// Older scenes store just {x, y}. Both states inherit that position until moved.
export function position(settings, format, phase) {
  const saved = settings?.alertPositions?.[format];
  const common = { x: saved?.x ?? 50, y: saved?.y ?? (format === 'vertical' ? 100 : 0) };
  if (saved?.scale) common.scale = saved.scale;
  return { ...common, ...saved?.[phase] };
}

export function setPosition(settings, format, phase, point) {
  const positions = settings.alertPositions ??= {};
  if (phase === 'both') {
    if (point) positions[format] = point;
    else delete positions[format];
  } else if (point) {
    (positions[format] ??= {})[phase] = point;
  } else delete positions[format]?.[phase];
}

// Fractions of the program frame, independent of editor zoom and canvas resolution.
export function alertRect(settings, format, phase, width, height) {
  const point = position(settings, format, phase);
  const margin = Math.min(.04, (1 - width) / 8);
  const travelX = 1 - width - 2 * margin;
  const travelY = .93 - height;
  return { phase, point, width, height, travelX, travelY,
    left: margin + travelX * point.x / 100, top: .035 + travelY * point.y / 100 };
}

export function movedPosition(rect, dx, dy) {
  const move = (value, delta, travel) => Math.max(0, Math.min(100, Math.round((value + delta * 100 / travel) * 10) / 10));
  return { ...rect.point, x: move(rect.point.x, dx, rect.travelX), y: move(rect.point.y, dy, rect.travelY) };
}
