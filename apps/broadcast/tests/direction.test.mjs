import test from 'node:test';
import assert from 'node:assert/strict';
import { clamp, composite, interpolateBox, participates, progress, transitions, withMotion } from '../web/motion.mjs';
import { presets, sequence } from '../web/sequences.mjs';
import { createSpin, spinAngle } from '../web/stream-tools-state.mjs';

test('each enabled format participates independently and a held program is isolated', () => {
  for (const horizontal of [false, true]) for (const vertical of [false, true]) {
    const scene = { outputs: { horizontal: { enabled: horizontal }, vertical: { enabled: vertical } } };
    for (const format of ['horizontal', 'vertical']) {
      assert.equal(participates({ format }, scene), scene.outputs[format].enabled);
      assert.equal(participates({ format, program: {} }, scene), false);
      assert.equal(participates({ format }, undefined), false);
    }
  }
});

test('smart movement preserves original geometry and crop', () => {
  const a = { x: 65, y: 70, w: 30, h: 30, crop: { left: 10, right: 0, top: 0, bottom: 0 } };
  const b = { x: 0, y: 0, w: 100, h: 100, crop: { left: 0, right: 0, top: 0, bottom: 0 } };
  const original = structuredClone([a, b]);
  assert.deepEqual(interpolateBox(a, b, 0), a);
  assert.deepEqual(interpolateBox(a, b, 1), b);
  const middle = interpolateBox(a, b, .5);
  assert.equal(middle.w, 65);
  assert.equal(middle.crop.left, 5);
  middle.crop.left = 44;
  assert.deepEqual([a, b], original);
  assert.equal(progress(100, 120, 500), 0);
  assert.equal(progress(900, 120, 500), 1);
  assert.equal(clamp(.5), .5);
});

test('wheel preset waits for the operator, draws once and restores only after the winner', () => {
  const steps = presets['Rueda de la Fortuna'].map(([type, value, ms]) => ({ type, value, ms }));
  let spin, finished = 0;
  const seen = [];
  const run = sequence(steps, ({ type, ms }, now) => {
    seen.push(type);
    if (type === 'wheel') return 600;
    if (type === 'spin') {
      spin = createSpin(['Uno', 'Dos'], now, 0, () => .6);
      return spin.end - now;
    }
    return ms;
  }, () => finished++);
  run.tick(0);
  run.tick(1600);
  run.tick(2200);
  run.tick(7000);
  assert.equal(run.paused, true);
  assert.equal(spin, undefined);
  run.resume(8000);
  run.resume(8000);
  assert.equal(spin.winner, 1);
  assert.equal(spinAngle(spin, 11300), spin.to);
  run.tick(11300);
  run.tick(16300);
  assert.equal(finished, 0);
  run.tick(16750);
  run.tick(18000);
  assert.equal(finished, 1);
  assert.deepEqual(seen, ['dim', 'title', 'wheel', 'spin', 'result', 'clear', 'reset']);
});

test('cancelling pending work cannot advance or finish twice', async () => {
  let unblock, called = 0, finished = 0;
  const run = sequence([{}, {}], () => {
    called++;
    return new Promise(resolve => { unblock = resolve; });
  }, () => finished++);
  run.tick(0);
  run.tick(1);
  run.stop();
  unblock();
  await Promise.resolve();
  run.tick(2);
  run.stop();
  assert.equal(called, 1);
  assert.equal(finished, 1);
});

test('a held title persists until resume and failure is reported once', () => {
  const failures = [];
  const run = sequence([{ type: 'hold' }, { type: 'missing' }], step => {
    if (step.type === 'missing') throw new Error('missing');
  }, error => failures.push(error.message));
  run.tick(0);
  run.tick(100000);
  assert.equal(run.paused, true);
  run.resume(100001);
  run.stop();
  assert.deepEqual(failures, ['missing']);
});

test('canvas state is restored even if a layer fails', () => {
  let depth = 0;
  const ctx = { canvas: { width: 720, height: 1280 }, save() { depth++; }, restore() { depth--; },
    translate() {}, scale() {}, beginPath() {}, rect() {}, clip() {}, fillRect() {} };
  function fail() { throw new Error('paint'); }
  for (const kind of Object.keys(transitions)) {
    assert.throws(() => composite(ctx, 'vertical', kind, .4, fail, fail, null, .5), /paint/);
    assert.equal(depth, 0);
  }
  assert.throws(() => withMotion(ctx, { x: 0, y: 0, w: 1, h: 1 }, 'horizontal',
    { kind: 'slide', phase: 'out', t: .4 }, fail), /paint/);
  assert.equal(depth, 0);
});
