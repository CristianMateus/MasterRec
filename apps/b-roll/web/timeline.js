export function getTimeline(section) {
  let total = 0;
  const entries = section.items.map(item => {
    const duration = item.kind === 'video' ? Math.min(item.duration, section.seconds) : section.seconds;
    const entry = { item, duration, start: total };
    total += duration;
    return entry;
  });
  return { entries, total };
}

export function getPosition(live, now = Date.now()) {
  return live.offset + (live.playing ? Math.max(0, now - live.anchor) / 1000 : 0);
}

export function getFrame(timeline, position) {
  const cycle = Math.floor(position / timeline.total);
  const time = position - cycle * timeline.total;
  const index = timeline.entries.findIndex(entry => time < entry.start + entry.duration);
  const entry = timeline.entries[index];
  return { index, entry, elapsed: time - entry.start, start: cycle * timeline.total + entry.start };
}
