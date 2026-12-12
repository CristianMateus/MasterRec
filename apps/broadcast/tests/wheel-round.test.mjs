import test from 'node:test';
import assert from 'node:assert/strict';
import { drawTicket, wheelPool } from '../web/stream-tools-state.mjs';
import { midiNotes } from '../web/wheel-midi.mjs';

test('50 different options per round, including across saves and between rounds', () => {
  const pool = wheelPool(Array.from({ length: 50 }, (_, i) => 'Desafío ' + i));
  let state = {}, last;
  for (let round = 0; round < 20; round++) {
    const winners = new Set();
    for (let i = 0; i < 50; i++) {
      const winner = drawTicket(pool, state, size => (i * 17 + round) % size);
      assert.notEqual(winner, last);
      winners.add(winner);
      last = winner;
      state = JSON.parse(JSON.stringify(state));
    }
    assert.equal(winners.size, 50);
  }
});

test('a constant draw cannot repeat an objective until all unique names have won', () => {
  const pool = wheelPool(['El salto', 'el   SALTO', 'Correr']);
  const state = {};
  assert.equal(drawTicket(pool, state, () => 0), 0);
  assert.equal(drawTicket(pool, state, () => 0), 2);
  assert.equal(drawTicket(pool, state, () => 0), 0);
  const edited = wheelPool(['Correr', 'El salto', 'Nuevo']);
  assert.equal(drawTicket(edited, state, n => n - 1), 2);
  assert.equal(drawTicket(edited, state, n => n - 1), 0);
});

function midi(...tracks) {
  const file = Buffer.from('4d54686400000006000' + (tracks.length > 1 ? '1' : '0') + '000' + tracks.length + '0060' +
    tracks.map(track => '4d54726b' + (track.length / 2).toString(16).padStart(8, '0') + track).join(''), 'hex');
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
}

test('MIDI type 0 supports multi-byte deltas, running status and velocity-zero releases', () => {
  const notes = midiNotes(midi('009045608140450000ff2f00'));
  assert.deepEqual(notes, [{ start: 0, end: 1, key: 69, velocity: 96 }]);
});

test('MIDI type 1 applies the separate tempo track and trims silence', () => {
  const notes = midiNotes(midi('00ff51030f424000ff2f00', '60903c4060803c0000ff2f00'));
  assert.deepEqual(notes, [{ start: 0, end: 1, key: 60, velocity: 64 }]);
});

test('malformed and silent MIDI files fail before replacing the selected sound', () => {
  assert.throws(() => midiNotes(new ArrayBuffer(3)), /incompleto/);
  assert.throws(() => midiNotes(midi('00903c')), /incompleto/);
  assert.throws(() => midiNotes(midi('00ff2f00')), /notas/);
});
