import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyCrop, resizePicture, sourcePlacement, trimByDrag } from '../web/transforms.mjs';

const canvas = { width: 1920, height: 1080 };
const media = { naturalWidth: 800, naturalHeight: 250 };
const box = () => ({ x: 5, y: 10, w: 90, h: 80, fit: 'contain', crop: emptyCrop() });
const place = item => sourcePlacement(item, canvas, media);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b);

test('resize follows visible corner, including a previously cropped picture', () => {
  const start = box();
  trimByDrag(start, place(start), 'nw', 5, 3);
  const next = structuredClone(start);
  const { visible } = place(start);
  resizePicture(next, start, 'nw', 11, 8, place(start), canvas, false);
  near(next.x + next.w, visible.x + visible.w);
  near(next.y + next.h, visible.y + visible.h);
  near(next.w / next.h, visible.w / visible.h);
  near(place(next).visible.h, next.h);
  assert.deepEqual(next.crop, start.crop);
});

test('edge resize stays centered and Shift stretches without adding letterbox space', () => {
  const start = box(), next = box();
  const placement = place(start);
  resizePicture(next, start, 'e', -10, 0, placement, canvas, false);
  near(next.w, 80);
  near(next.y + next.h / 2, 50);
  near(next.w / next.h, placement.visible.w / placement.visible.h);
  resizePicture(next, start, 'e', -10, 0, placement, canvas, true);
  near(next.h, placement.visible.h);
  near(next.y, placement.visible.y);
  near(place(next).visible.w, next.w);
  assert.equal(next.fit, 'stretch');
});

test('fill frames and non-media widgets retain independent width and height', () => {
  const start = { ...box(), fit: 'cover' };
  for (const placement of [null, place(start)]) {
    const next = structuredClone(start);
    resizePicture(next, start, 'e', -10, 0, placement, canvas, false);
    near(next.h, start.h);
    near(next.w, 80);
  }
});
