const edges = [0, 1, 3, 8, 22, 64];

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
