import test from 'node:test';
import assert from 'node:assert/strict';
import { createSongBars } from '../web/song-bars.mjs';

const song = { title: 'Prueba', artist: 'Estudio' };

test('Las barras siguen bandas independientes y caen en silencio', () => {
  const update = createSongBars();
  const bins = new Uint8Array(128);
  const meter = { getByteFrequencyData: out => out.set(bins) };
  assert.deepEqual([...update(song, meter, 0)], [6, 6, 6, 6, 6]);
  bins[4] = 255;
  const peak = [...update(song, meter, 33)];
  assert.deepEqual(peak, [6, 6, 37.5, 6, 6]);
  bins.fill(0);
  assert.ok(update(song, meter, 66)[2] < peak[2]);
});

test('Sin medidor la animación varía con el tiempo y la canción', () => {
  const update = createSongBars();
  const first = [...update(song, null, 500)];
  assert.notDeepEqual([...update(song, null, 700)], first);
  assert.notDeepEqual([...update({ ...song, title: 'Otra' }, null, 500)], first);
  assert.deepEqual([...update(song, null, 500)], first);
});
