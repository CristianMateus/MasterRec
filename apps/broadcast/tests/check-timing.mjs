import assert from 'node:assert/strict';

// Match both calculations to the very same output packets. FFmpeg writes the
// progress report and packet stats to separate pipes, so join by frame number.
export function checkTiming(trace, format, { paced = false } = {}) {
  const packets = [], reports = [];
  let repeats = 0, maxGapMs = 0, maxInputMs = 0;
  let lastAudio, maxAudioGapMs = 0;
  for (const line of trace.split(/\r?\n/)) {
    const [kind, output, ...fields] = line.split(/[ ,]/);
    if (output !== format) continue;
    if (kind === 'sample') {
      const [, mediaUs, frames, duplicate, , time, rate] = fields.map(Number);
      reports.push({ mediaUs, frames, duplicate, time, rate });
    } else if (kind === 'audio') {
      const [wall, , pts] = fields.map(Number);
      if (lastAudio && pts >= 3) maxAudioGapMs = Math.max(maxAudioGapMs, wall - lastAudio);
      lastAudio = wall;
    } else if (kind === 'video') {
      const [wall, index, pts, input, source] = fields.map(Number);
      assert.equal(index, packets.length);
      const last = packets.at(-1);
      if (last) {
        if (last.source === source) repeats++;
        if (pts >= 3) {
          maxGapMs = Math.max(maxGapMs, wall - last.wall);
          maxInputMs = Math.max(maxInputMs, Math.round(1000 * (input - last.input)));
        }
      }
      packets.push({ wall, pts, source, input, repeats });
    }
  }
  assert.ok(packets.length > 90 && reports.length > 2, 'Missing video timing data');
  let old, recent, falseDips = 0, samples = 0, slow = 0;
  for (const report of reports) {
    old ??= report;
    recent ??= report;
    const end = packets[report.frames - 1];
    assert.ok(end);
    if (report.mediaUs - old.mediaUs >= 3e6) {
      const start = packets[old.frames - 1];
      const count = report.frames - old.frames - (report.duplicate - old.duplicate);
      const legacy = count * 1e6 / (report.mediaUs - old.mediaUs);
      const distinct = report.frames - old.frames - (end.repeats - start.repeats);
      if (legacy < 28.5 && distinct / (end.pts - start.pts) >= 29.5 &&
          1000 * distinct / (end.wall - start.wall) >= 29.5) falseDips++;
      old = report;
    }
    if (!Number.isFinite(report.rate)) continue;
    const start = packets[recent.frames - 1];
    const distinct = report.frames - recent.frames - (end.repeats - start.repeats);
    const expected = 1000 * distinct / Math.max(report.time - recent.time, (end.pts - start.pts) * 1000);
    // FFmpeg may count a repeat while its packet is still in the encoder.
    assert.ok(Math.abs(expected - report.rate) < 1, 'Indicator disagrees with video packet cadence');
    samples++;
    if (report.rate < 28.5) slow++;
    recent = report;
  }
  assert.ok(samples > 0);
  console.log(format, { packets: packets.length, repeats, maxGapMs, maxAudioGapMs, maxInputMs, falseDips, samples, slow });
  if (paced) {
    assert.ok(maxGapMs < 250, 'Quarter-second burst in paced video after startup');
  }
}
