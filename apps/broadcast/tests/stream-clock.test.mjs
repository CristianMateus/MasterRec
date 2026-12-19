import test from 'node:test';
import assert from 'node:assert/strict';
import { streamClock, streamRate } from '../stream-clock.mjs';

test('77 unique packets over 2.562 s do not become 25 fps when the audio clock jumps', () => {
  const before = { time: 0, frames: 469, duplicate: 5 };
  const after = { time: 2562, frames: 546, duplicate: 5 };
  assert.equal(Math.round(77 / 3.029292), 25);
  assert.equal(Math.round(streamRate(before, after)), 30);
  const sample = streamClock();
  sample(0, 469, 5);
  assert.equal(sample(2562, 546, 5).rate, undefined);
  assert.equal(Math.round(sample(3095, 562, 5).rate), 30);
});

test('real delivery slowdown, repeated frames, stalls and catch-up are distinct', () => {
  const sample = streamClock();
  sample(0, 0, 0);
  assert.equal(sample(3000, 75, 0).rate, 25);
  assert.equal(sample(6000, 165, 15).rate, 25);
  assert.equal(sample(9000, 165, 15).rate, 0);
  const recovered = sample(12000, 285, 35);
  assert.equal(recovered.rate, 25);
  assert.equal(recovered.intervalRate, 250 / 12);
  assert.equal(sample(15000, 375, 35).rate, 30);
});

test('outputs own independent windows, including when counters restart', () => {
  const h = streamClock(), v = streamClock();
  h(200, 500, 6);
  v(200, 50, 0);
  assert.equal(h(3200, 10, 0).rate, undefined);
  assert.equal(v(3200, 140, 15).rate, 25);
  assert.equal(h(6200, 100, 0).rate, 30);
});
