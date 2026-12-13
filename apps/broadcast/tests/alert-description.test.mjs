import test from 'node:test';
import assert from 'node:assert/strict';
import { currentPage, descriptionPages, openDescription } from '../web/alert-description.mjs';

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
