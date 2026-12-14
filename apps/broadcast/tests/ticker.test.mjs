import assert from 'node:assert/strict';
import test from 'node:test';
import { distance, retime, tickerLine } from '../web/ticker.mjs';

test('ticker timing uses elapsed time and direction changes preserve the current position', () => {
  const left = retime(null, {}, 1000);
  assert.equal(distance(left, 2000), -3);
  const right = retime(left, { tickerDirection: 'right', tickerSpeed: 5 }, 2000);
  assert.equal(distance(right, 2000), -3);
  assert.equal(distance(right, 3000), 2);
  const paused = retime(right, { tickerPaused: true }, 3000);
  assert.equal(distance(paused, 9000), 2);
  assert.equal(distance(retime(paused, {}, 9000), 10000), -1);
});

test('ticker separates messages and ignores empty lines', () => {
  assert.equal(tickerLine('  Gracias 💚\r\n\n  ¡Vamos! '), 'Gracias 💚   •   ¡Vamos!');
  assert.equal(tickerLine('\n   '), '');
});
