import assert from 'node:assert/strict';
import test from 'node:test';
import { alertRect, movedPosition, position, setPosition } from '../web/alert-placement.mjs';

test('old settings remain shared until an individual state is moved', () => {
  const settings = { alertPositions: { horizontal: { x: 20, y: 45 } } };
  setPosition(settings, 'horizontal', 'compact', { x: 8, y: 87 });
  assert.deepEqual(position(settings, 'horizontal', 'expanded'), { x: 20, y: 45 });
  assert.deepEqual(position(settings, 'horizontal', 'compact'), { x: 8, y: 87 });
  assert.deepEqual(position(settings, 'vertical', 'compact'), { x: 50, y: 100 });
  setPosition(settings, 'horizontal', 'compact', null);
  assert.deepEqual(position(settings, 'horizontal', 'compact'), { x: 20, y: 45 });
  setPosition(settings, 'horizontal', 'both', null);
  assert.deepEqual(position(settings, 'horizontal', 'expanded'), { x: 50, y: 0 });
});

test('drag follows the pointer within the available area, even for a full vertical card', () => {
  const settings = {};
  const rect = alertRect(settings, 'vertical', 'expanded', .92, .15);
  assert.deepEqual(movedPosition(rect, -1, 1), { x: 0, y: 100 });
  setPosition(settings, 'vertical', 'expanded', movedPosition(rect, .02, -.25));
  const moved = alertRect(settings, 'vertical', 'expanded', .92, .15);
  assert.ok(Math.abs(moved.left - rect.left - .02) < .001);
  assert.ok(Math.abs(moved.top - rect.top + .25) < .001);
  assert.ok(moved.left + moved.width < 1);
});
