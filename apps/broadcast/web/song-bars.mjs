const edges = [0, 1, 3, 8, 22, 64];

export function createSongCard(fitText) {
  const layouts = new Map();
  return function draw(ctx, x, y, w, h, song, bars, lines = []) {
    if (!song || w <= 0 || h <= 0) return;
    const height = 88 + 32 * lines.length + (song.fan ? 26 : 0);
    const unit = Math.min(w / 290, h / height);
    const width = w / unit;
    ctx.save();
    try {
      ctx.translate(x, y);
      ctx.scale(unit, unit);
      ctx.beginPath();
      ctx.roundRect(0, 0, width, height, 16);
      ctx.fillStyle = 'rgba(12,16,24,.96)';
      ctx.fill();
      ctx.fillStyle = '#ff617a';
      for (let i = 0; i < bars.length; i++) ctx.fillRect(15 + i * 7, 44 - bars[i] / 2, 4, bars[i]);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const available = Math.floor(width - 76);
      let labels = layouts.get(available);
      if (!labels || labels.song.title !== song.title || labels.song.artist !== song.artist || labels.lines !== lines || labels.song.fan !== song.fan) {
        ctx.font = '700 30px system-ui';
        const title = fitText(ctx, song.title, available);
        ctx.font = '500 24px system-ui';
        const artist = fitText(ctx, song.artist, available);
        ctx.font = '600 19px system-ui';
        const fan = song.fan && fitText(ctx, 'Pidió ' + song.fan, available + 44);
        labels = { song, title, artist, lines, fan, rows: lines.map(line => fitText(ctx,line,available + 44)) };
        if (layouts.size >= 4) layouts.delete(layouts.keys().next().value);
        layouts.set(available, labels);
      }
      ctx.font = '700 30px system-ui';
      ctx.fillStyle = '#fff';
      ctx.fillText(labels.title, 60, labels.artist ? 27 : 43);
      if (labels.artist) {
        ctx.font = '500 24px system-ui';
        ctx.fillStyle = '#ffacba';
        ctx.fillText(labels.artist, 60, 61);
      }
      if (labels.fan) {
        ctx.font = '600 19px system-ui';
        ctx.fillStyle = '#ffacba';
        ctx.fillText(labels.fan, 16, 94);
      }
      if (labels.rows.length) {
        ctx.fillStyle = '#ffffff30';
        const top = labels.fan ? 110 : 84;
        ctx.fillRect(16, top, width - 32, 1);
        ctx.font = '600 19px system-ui';
        ctx.fillStyle = '#d9dfeb';
        for (let i = 0; i < labels.rows.length; i++) ctx.fillText(labels.rows[i], 16, top + 17 + i * 32);
      }
    } finally { ctx.restore(); }
  };
}

export function createSongBars() {
  const heights = new Float32Array(5).fill(6);
  const bins = new Uint8Array(128); // Mixer analysers use a 256-point FFT.
  let previous = '';
  let seed = 0;
  return function update(song, meter, now) {
    const key = song.title + '\n' + song.artist;
    if (key !== previous) {
      previous = key;
      seed = 0;
      for (const char of key) seed = (seed * 31 + char.codePointAt(0)) >>> 0;
      heights.fill(6);
    }
    meter?.getByteFrequencyData(bins);
    const phase = now * (0.005 + (seed % 60) / 10000);
    for (let i = 0; i < heights.length; i++) {
      let level = 0;
      if (meter) {
        for (let j = edges[i]; j < edges[i + 1]; j++) level = Math.max(level, bins[j] / 255);
        level *= level;
      } else {
        level = 0.48 + 0.3 * Math.sin(phase + i * 1.6) +
          0.18 * Math.sin(phase * (1.4 + i * 0.17) + (seed % 97));
      }
      const target = 6 + 42 * level;
      heights[i] += (target - heights[i]) * (target > heights[i] ? 0.75 : 0.24);
    }
    return heights;
  };
}
