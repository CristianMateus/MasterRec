import test from 'node:test';
import assert from 'node:assert/strict';
import { captureBitrate, displayVideo, framePeriod, keyframeFrames, previewStride, previewDue, programFps, projectorDeadline } from '../web/video-profile.mjs';

test('vertical projector tracks display refresh without periodic stalls or bursts', () => {
  for (const hz of [59.94, 60, 75, 120, 144]) {
    let due = framePeriod;
    const times = [];
    for (let i = 0; i < hz * 60; i++) {
      const refresh = i * 1000 / hz;
      const deadline = projectorDeadline(due, refresh, !times.length);
      if (deadline === null) continue;
      times.push(refresh);
      due = deadline + framePeriod;
    }
    assert.ok(Math.abs(times.length - 1800) <= 4, hz + ' Hz: ' + times.length);
    assert.ok(times.slice(1).every((t,i) => t - times[i] < 42 && t - times[i] > 20));
  }
  assert.equal(projectorDeadline(100, 180, false), 180);
  assert.equal(projectorDeadline(100, 96, true), 96);
  assert.equal(projectorDeadline(100, 80, true), null);
});

test('display capture, production clock and FFmpeg share the 30 fps profile', () => {
  assert.equal(programFps, 30);
  assert.equal(framePeriod, 1000 / 30);
  assert.equal(keyframeFrames, programFps * 2);
  assert.deepEqual(displayVideo(), { width:{ideal:1920}, height:{ideal:1080}, frameRate:{ideal:30, max:30} });
});

test('preview pressure does not change recording quality', () => {
  assert.equal(previewStride(false, false, false), 1);
  assert.equal(previewStride(true, false, false), 2);
  assert.equal(previewStride(true, true, false), 3);
  assert.equal(previewStride(false, true, false), 2);
  assert.equal(previewStride(true, true, true), 3);
  assert.equal(captureBitrate(1080, true), 20000000);
  assert.equal(captureBitrate(720, true), 10000000);
  assert.equal(captureBitrate(1080, false), 14000000);
});

test('live editor limits the idle scene to at most ten paints per second', () => {
  for (const stride of [1, 2, 3]) {
    const scheduled = Array.from({ length: programFps * 2 / stride }, (_, i) => i % 6);
    assert.equal(scheduled.filter(t => previewDue(t, stride, true)).length, 60 / stride);
    assert.equal(scheduled.filter(t => previewDue(t, stride, false)).length, [0, 20, 15, 10][stride]);
  }
});
