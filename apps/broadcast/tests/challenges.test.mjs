import test from 'node:test';
import assert from 'node:assert/strict';
import { expired, formatTime, parseChallenges, remaining, startChallenge, togglePause } from '../web/stream-tools-state.mjs';

test('durations stay with their own line, including repeated challenges', () => {
  const entries = parseChallenges('Saltar | 02:30\n\nSaltar\nSaltar | 00:15\nPuntos | 50\nX | 1:70');
  assert.deepEqual(entries.map(item => item.seconds), [150, 0, 15, 0, 0]);
  assert.deepEqual(entries.map(item => item.name), ['Saltar', 'Saltar', 'Saltar', 'Puntos | 50', 'X | 1:70']);
  assert.deepEqual(parseChallenges('Saltar | 00:15\nSaltar | 02:30'), [entries[2], entries[0]]);
});

test('both formats share the deadline, pause preserves fractions and expiry allows four seconds', () => {
  const formats = ['horizontal', 'vertical'];
  const goal = startChallenge({ name: 'Sin saltar', seconds: 90 }, formats, 3300);
  formats.pop();
  assert.equal(goal.formats.size, 2);
  assert.equal(formatTime(remaining(goal, 3300)), '01:30');
  togglePause(goal, 4800);
  assert.equal(remaining(goal, 50000), 89);
  assert.equal(expired(goal, 150000), false);
  togglePause(goal, 150000);
  assert.equal(remaining(goal, 238499), 1);
  assert.equal(remaining(goal, 238500), 0);
  assert.equal(expired(goal, 242499), false);
  assert.equal(expired(goal, 242500), true);
});

test('untimed goals persist and never leak to a nonparticipating format', () => {
  const goal = startChallenge({ name: 'Última ronda', seconds: 0 }, ['vertical'], 0);
  assert.equal(goal.formats.has('horizontal'), false);
  assert.equal(remaining(goal, 999999), null);
  assert.equal(expired(goal, 999999), false);
});
