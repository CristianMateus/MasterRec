import test from 'node:test';
import assert from 'node:assert/strict';
import { captureBitrate, displayVideo, framePeriod, keyframeFrames, previewStride, previewDue, programFps } from '../web/video-profile.mjs';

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
