import test from 'node:test';
import assert from 'node:assert/strict';
import { currentPage, descriptionOffset, descriptionPages, drawCompactDescription, openDescription } from '../web/alert-description.mjs';

test('compact text waits four seconds after the final page and scrolls only where clipped', () => {
  const goal = { pages: [['A'], ['B']], detailWidth: 756 };
  openDescription(goal, 1000, 5);
  assert.equal(descriptionOffset(goal, 15000, 600), 0);
  assert.equal(descriptionOffset(goal, 16000, 600), 45);
  assert.equal(descriptionOffset(goal, 16000, 756), 0);
  assert.equal(descriptionOffset(goal, 33000, 600), 0);
  openDescription(goal, 34000, 5, 1);
  assert.equal(descriptionOffset(goal, 44000, 600), 45);
});

test('text moves left and the next copy enters from the right without reversing', () => {
  const goal = { compactAt: 0, detailWidth: 756, detailLine: 'Texto largo' };
  function positions(now) {
    const x = [];
    drawCompactDescription({
      save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
      fillText(_, left) { x.push(left); }
    }, goal, now, 600);
    return x;
  }
  assert.deepEqual(positions(4000), [20]);
  assert.deepEqual(positions(5000), [-25]);
  assert.deepEqual(positions(9000), [-205, 605]);
  assert.deepEqual(positions(21000), [65]);
  assert.deepEqual(positions(22000), [20]);
});

test('each manual collapse restarts the reading pause, including in manual page mode', () => {
  const goal = { pages: [['A']], detailWidth: 900 };
  openDescription(goal, 1000, 0);
  assert.equal(descriptionOffset(goal, 99000, 600), 0);
  openDescription(goal, 100000, 0, -1);
  assert.equal(descriptionOffset(goal, 105000, 600), 45);
  openDescription(goal, 106000, 0);
  openDescription(goal, 107000, 0, -1);
  assert.equal(descriptionOffset(goal, 110999, 600), 0);
});

test('wrapping respects words, bounds and long strings without dropping text', () => {
  const measure = line => Array.from(line).length;
  assert.deepEqual(descriptionPages('  uno   dos tres\ncuatro cinco', 7, 2, measure),
    [['uno dos', 'tres'], ['cuatro', 'cinco']]);
  const text = '🚗'.repeat(45);
  const pages = descriptionPages(text, 5, 4, measure);
  assert.deepEqual(pages.map(lines => lines.length), [4, 4, 1]);
  assert.equal(pages.flat().join(''), text);
  assert.deepEqual(descriptionPages('   ', 10, 2, measure), []);
});

test('pages advance together, collapse and reopen without changing the challenge deadline', () => {
  const goal = { pages: [['A'], ['B']], end: 80000 };
  openDescription(goal, 1000, 5);
  assert.equal(currentPage(goal, 5999), 0);
  assert.equal(currentPage(goal, 6000), 1);
  assert.equal(currentPage(goal, 11000), -1);
  openDescription(goal, 12000, 5);
  assert.equal(currentPage(goal, 12000), 0);
  openDescription(goal, 12200, 5, -1);
  assert.equal(currentPage(goal, 18000), -1);
  assert.equal(goal.end, 80000);
});

test('manual mode holds the chosen page, short alerts stay compact', () => {
  const goal = { pages: [['A'], ['B']] };
  openDescription(goal, 1000, 0, 1);
  assert.equal(currentPage(goal, 9999999), 1);
  assert.equal(currentPage({}, 3000), -1);
  assert.equal(currentPage(null, 3000), -1);
});
