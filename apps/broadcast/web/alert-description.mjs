// Both outputs use the same page and deadline. The narrower participating
// layout determines the line breaks so one button controls both reliably.
export function descriptionPages(text, width, linesPerPage, measure) {
  const pages = [];
  let lines = [], line = '';
  function flush() {
    if (!line) return;
    lines.push(line);
    line = '';
    if (lines.length === linesPerPage) {
      pages.push(lines);
      lines = [];
    }
  }
  for (const word of text.trim().split(/\s+/)) {
    if (!word) continue;
    const candidate = line ? line + ' ' + word : word;
    if (measure(candidate) <= width) {
      line = candidate;
      continue;
    }
    flush();
    for (const char of word) {
      if (measure(line + char) > width) flush();
      line += char;
    }
  }
  flush();
  if (lines.length) pages.push(lines);
  return pages;
}

export function openDescription(goal, now, seconds, page = 0) {
  goal.detailStart = now;
  goal.detailInterval = seconds * 1000;
  goal.detailPage = page;
  goal.compactAt = page < 0 ? now : seconds ? now + (goal.pages.length - page) * goal.detailInterval : Infinity;
}

// The production clock drives both outputs. Only the clipped text moves, in 720p units.
export function descriptionOffset(goal, now, available) {
  if (goal.detailWidth <= available) return 0;
  const elapsed = Math.max(0, now - goal.compactAt - 4000);
  return (elapsed * 45 / 1000) % (goal.detailWidth + 54);
}

export function drawCompactDescription(ctx, goal, now, available) {
  const shift = descriptionOffset(goal, now, available);
  if (goal.detailWidth <= available) {
    ctx.fillText(goal.detailLine, 20, 74);
    return;
  }
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(20, 60, available, 30);
    ctx.clip();
    const next = goal.detailWidth + 54 - shift;
    if (shift < goal.detailWidth) ctx.fillText(goal.detailLine, 20 - shift, 74);
    if (next < available) ctx.fillText(goal.detailLine, 20 + next, 74);
  } finally { ctx.restore(); }
}

export function currentPage(goal, now) {
  if (!goal?.pages?.length || goal.detailPage < 0) return -1;
  const elapsed = Math.max(0, now - goal.detailStart);
  const index = goal.detailPage + (goal.detailInterval ? Math.floor(elapsed / goal.detailInterval) : 0);
  return index < goal.pages.length ? index : -1;
}
