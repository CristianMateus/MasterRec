import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpin, readWheelOptions, wheelSectors, wheelOpacity } from '../web/stream-tools-state.mjs';

test('pasted lists keep names and repetitions, ignoring blank lines', () => {
  const long = 'Ejemplo '.repeat(30).trim();
  assert.deepEqual(readWheelOptions(' Uno \r\n\n Uno\n' + long), ['Uno', 'Uno', long]);
});

test('every ticket participates even when the drawing groups large lists', () => {
  for (const count of [2, 11, 16, 17, 36, 37, 50, 60, 61, 2000, 100001]) {
    const options = Array.from({ length: count }, (_, index) => 'Opción ' + (index + 1));
    const sectors = wheelSectors(options);
    assert.equal(sectors.length, count > 60 ? 16 : count);
    assert.equal(sectors[0].start, 0);
    assert.equal(sectors.at(-1).end, 1);
    for (let i = 1; i < sectors.length; i++) assert.equal(sectors[i].start, sectors[i - 1].end);
    for (const index of [0, Math.floor(count / 2), count - 1]) {
      const spin = createSpin(options, 0, 0, () => (index + .5) / count);
      assert.equal(spin.winner, index);
      const point = 1 - spin.to / (2 * Math.PI) % 1;
      assert.ok(Math.abs(point - (index + .5) / count) < 1e-9);
    }
  }
});

test('auto-hide counts from the result, leaves later spins alone and supports manual mode', () => {
  const first = { end: 3300, delay: 5000 };
  assert.equal(wheelOpacity(first, 0), 1);
  assert.equal(wheelOpacity(first, 8300), 1);
  assert.equal(wheelOpacity(first, 8500), .5);
  assert.equal(wheelOpacity(first, 8700), 0);
  assert.equal(wheelOpacity({ end: 9500, delay: 5000 }, 8700), 1);
  assert.equal(wheelOpacity({ ...first, delay: 0 }, 90000), 1);
  assert.equal(wheelOpacity({ ...first, hidden: true }, 100), 0);
});
