import test from 'node:test';
import assert from 'node:assert/strict';
import { fitTitle, drawTitle } from '../web/titles.mjs';

test('manual breaks, long words and wrapped titles fit without squeezing', () => {
  const ctx = { measureText(value) { return { width: value.length * Number(this.font.split(' ')[1].slice(0, -2)) * .55 }; } };
  for (const [w, h] of [[620, 170], [1100, 100]]) {
    const text = 'Primera línea\n\n' + 'juego'.repeat(40);
    const { size, lines } = fitTitle(ctx, text, w, h);
    assert.ok(lines.includes(''));
    assert.equal(lines.join('').replaceAll(' ', ''), text.replace(/\s/g, ''));
    assert.ok(lines.length * size * 1.25 <= h);
    assert.ok(lines.every(line => line.length * size * .55 <= w));
  }
});

test('unchanged titles reuse measurements across two output sizes', () => {
  const source = {};
  let count = 0;
  const ctx = { save() {}, restore() {}, fillRect() {}, fillText() {},
    measureText() { count++; return { width: 20 }; } };
  const frame = () => {
    for (const w of [720, 1280]) drawTitle(ctx, source, {}, 'Texto', 0, 0, w, 100);
  };
  frame();
  const first = count;
  assert.ok(first > 0);
  frame();
  assert.equal(count, first);
});
