import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlazaOutings, normalizePlazaWalk, outingPose, paintVisitors } from '../web/avatar-plaza.mjs';
import { resolveWalk, walkingPositions } from '../web/avatar-plaza.mjs';

test('follow uses source coordinates, excludes cropped or hidden points and keeps manual edits', () => {
  const manual = { x: .42, y: .2 };
  const walk = { start: .1, end: .8, floor: .9, tv: manual, follow: true, pets: true };
  const raw = { x: -25, y: 0, w: 150, h: 100 };
  const rect = { x: 0, y: 0, w: 100, h: 100 };
  const points = { tv: { x: .5, y: .4 }, cat: { x: .1, y: .1 }, cheems: { x: .6, y: .8 } };
  const result = resolveWalk(walk, points, raw, rect);
  assert.deepEqual(result.tv, { x: .5, y: .4 });
  assert.equal(result.cat, undefined);
  assert.deepEqual(result.cheems, { x: .65, y: .8 });
  assert.equal(resolveWalk(walk, {}, raw, rect).tv, undefined);
  assert.equal(walk.tv, manual);
  assert.deepEqual(normalizePlazaWalk(walk), walk);
});

test('individual clocks vary distances and leave space for six walkers', () => {
  const people = new Map(Array.from({ length: 6 }, (_, slot) => [slot, { slot, born: slot * 12 }]));
  const distances = new Set();
  for (let time = 100; time < 60000; time += 50) {
    const xs = walkingPositions(time, 240, 10, people);
    assert.ok(xs[0] >= 20 && xs.at(-1) <= 220);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 32);
    distances.add(Math.round(xs[1] - xs[0]));
  }
  assert.ok(distances.size > 5);
});

test('validates finite bounds and optional interaction points', () => {
  assert.equal(normalizePlazaWalk({ start: .45, end: .46, floor: .7 }), undefined);
  assert.equal(normalizePlazaWalk({ start: .4, end: .8, floor: NaN }), undefined);
  assert.equal(normalizePlazaWalk({ start: -.2, end: .8, floor: .8 }), undefined);
  assert.deepEqual(normalizePlazaWalk({
    start: .2, end: .8, floor: .75, sofa: { x: .1, y: .45, other: 3 }, tv: { x: 1.1, y: .2 }
  }), { start: .2, end: .8, floor: .75, sofa: { x: .1, y: .45 } });
});

test('an outing reserves one visitor per format with independent scene keys and a pause', () => {
  const outings = createPlazaOutings(() => 0);
  const first = { id: 'first' };
  const second = { id: 'second' };
  const people = new Map([[first.id, first], [second.id, second]]);
  const outputs = { horizontal: { checked: true }, vertical: { checked: true } };
  const walk = { start: .2, end: .8, floor: .7, sofa: { x: .3, y: .5 }, tv: { x: .7, y: .3 } };
  const routes = {
    horizontal: { key: 'scene-one:avatar', walk },
    vertical: { key: 'retained:avatar', walk: { ...walk, sofa: undefined } }
  };
  const tick = time => outings.tick(time, people, routes, outputs);
  tick(0);
  tick(2999);
  assert.equal(outings.current('horizontal', routes.horizontal.key), undefined);
  tick(3000);
  assert.deepEqual(outings.current('horizontal', 'scene-one:avatar'), { person: first, kind: 'sofa', start: 3000 });
  assert.deepEqual(outings.current('vertical', 'retained:avatar'), { person: first, kind: 'tv', start: 3000 });
  assert.equal(outings.current('vertical', 'scene-one:avatar'), undefined);
  routes.horizontal = { key: 'scene-two:avatar', walk };
  tick(3100);
  assert.equal(outings.current('horizontal', 'scene-one:avatar'), undefined);
  assert.equal(outings.current('horizontal', 'scene-two:avatar'), undefined);
  people.delete(first.id);
  tick(3400);
  assert.equal(outings.current('vertical', 'retained:avatar'), undefined);
  tick(6400);
  assert.deepEqual(outings.current('vertical', 'retained:avatar'), { person: second, kind: 'tv', start: 6400 });
  outputs.vertical.checked = false;
  tick(6500);
  assert.equal(outings.current('vertical', 'retained:avatar'), undefined);
  tick(11800);
  assert.equal(outings.current('horizontal', 'scene-two:avatar'), undefined, 'completed outings leave a pause');
});

test('a visitor approaches, jumps, stops on the widget and returns to the floor path', () => {
  const pose = elapsed => outingPose(elapsed, 70, 110, 150, 180, 230, 45, 20);
  assert.deepEqual(pose(0), { x: 70, y: 150 });
  assert.deepEqual(pose(900), { x: 180, y: 150 });
  assert.deepEqual(pose(1200), { x: 205, y: 77.5 });
  assert.deepEqual(pose(2500), { x: 230, y: 45, resting: true });
  assert.deepEqual(pose(4500), { x: 180, y: 150 });
  assert.deepEqual(pose(5400), { x: 110, y: 150 });
});

test('formation remains inside the configured strip with one or six visitors', () => {
  for (const count of [1, 6]) {
    const visitors = new Map(Array.from({ length: count }, (_, slot) =>
      [slot, { slot, born: 0 }]));
    for (const now of [0, Math.PI * 1050, Math.PI * 3150]) {
      const positions = [];
      let level = 0;
      const ctx = new Proxy({
        save() { level++; },
        restore() { level--; },
        translate(x, y) { if (level === 2 && y > 0) positions.push({ x, y }); }
      }, { get: (target, prop) => target[prop] ?? (() => {}) });
      paintVisitors(ctx, visitors, now, false, 100, 300, 500, 800, { start: .2, end: .8, floor: .65 });
      assert.equal(level, 0);
      assert.equal(positions.length, count);
      assert.ok(positions.every(({ x, y }) => x >= 200 && x <= 500 && y >= 813 && y <= 820));
    }
  }
});
