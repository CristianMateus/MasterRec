import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEntry, seconds, clock } from '../web/episodes.mjs';

test('episode overrides do not mutate destination defaults or legacy projects', () => {
  const global = Object.freeze({ kind: 'slide', ms: 550 });
  const scene = Object.freeze({ kind: 'fade', ms: 300 });
  assert.deepEqual(resolveEntry(global), global);
  assert.deepEqual(resolveEntry(global, scene, { kind: 'scene' }), scene);
  assert.deepEqual(resolveEntry(global, scene, { kind: 'global' }), global);
  assert.deepEqual(resolveEntry(global, scene, { kind: 'cut', ms: 40 }), { kind: 'cut', ms: 100 });
  assert.deepEqual(resolveEntry(global, { kind: 'bad' }), global);
  assert.equal(resolveEntry(global, scene, { kind: 'zoom', ms: 9900 }).ms, 5000);
});

test('durations support long episodes, reject invalid times and preserve seconds', () => {
  assert.equal(seconds('2'), 120);
  for (const n of [1, 61, 3600, 86400]) assert.equal(seconds(clock(n)), n);
  for (const bad of ['0', '', '0:60', '03:1', '-1', '1440:01']) assert.equal(seconds(bad), null);
});
