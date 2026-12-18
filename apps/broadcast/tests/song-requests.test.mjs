import test from 'node:test';
import assert from 'node:assert/strict';
import { drawRequests, readRequests } from '../web/song-requests.mjs';

test('Older projects and invalid requests do not populate the queue', () => {
  assert.deepEqual(readRequests(undefined), []);
  assert.deepEqual(readRequests([null, {}, { title: '  ' }, { title: ' Uno ', fan: 2 }]),
    [{ title: 'Uno', artist: '', fan: '' }]);
});

test('Drawing is repeatable across outputs, hides empty lists and shows overflow', () => {
  const items = Array.from({ length: 7 }, (_, i) => ({ title: 'Tema ' + i, fan: '@fan' }));
  const labels = [];
  const ctx = new Proxy({ fillText: label => labels.push(label) }, { get: (obj, key) => obj[key] ?? (() => {}) });
  drawRequests(ctx, 0, 0, 640, 480, [], false);
  assert.deepEqual(labels, []);
  for (const [w, h] of [[600, 490], [820, 630]]) {
    labels.length = 0;
    drawRequests(ctx, 0, 0, w, h, items, true);
    assert.ok(labels.includes('+2 más') && labels.includes('▶') && labels.includes('Pidió @fan'));
    assert.deepEqual(labels.filter(text => text.startsWith('Tema')), items.slice(0, 5).map(item => item.title));
  }
});
