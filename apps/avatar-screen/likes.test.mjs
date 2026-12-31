import assert from "node:assert/strict";
import test from "node:test";
import { defaults, validSettings, updatePower, likeFeed, broadcastLikeFeed } from "./likes.mjs";

test("Broadcast likes use exact totals, retain the high-water mark and isolate pairings", () => {
  const feed = broadcastLikeFeed();
  const session = "11111111-1111-4111-8111-111111111111";
  const next = "22222222-2222-4222-8222-222222222222";
  assert.equal(feed.read({}), undefined);
  assert.deepEqual(feed.read({ session, estimate:1200 }), { changed:false, exact:false, total:0 });
  assert.equal(feed.read({ session, total:125 }).total, 125);
  assert.equal(feed.read({ session, total:99 }).total, 125);
  feed.reset();
  assert.equal(feed.read({ session, total:125 }).total, 0);
  assert.equal(feed.read({ session, total:160 }).total, 35);
  assert.deepEqual(feed.read({ session:next, total:12 }), { changed:true, exact:true, total:12 });
});

test("TikFinity keeps cumulative totals across replays and resets", () => {
  const feed = likeFeed();
  const send = data => feed.read(JSON.stringify({ event: "like", data }));
  assert.equal(send({ totalLikeCount: "99", likeCount: 8 }), 99);
  assert.equal(send({ totalLikeCount: 99 }), undefined);
  assert.equal(send({ total: 98 }), undefined);
  assert.equal(send({ likeCount: 1, common: { msgId: "12345678901234567890" } }), 100);
  feed.reset();
  assert.equal(send({ likeCount: 1, msgId: "12345678901234567890" }), undefined);
  assert.equal(send({ totalLikeCount: 100 }), undefined);
  assert.equal(send({ totalLikeCount: 501 }), 401);
});

test("ignore malformed events, unsafe numbers and anonymous deltas", () => {
  const feed = likeFeed();
  for (const input of [null, "{", "null", '{"event":"gift","data":{"total":10}}',
    ...[{ likeCount: 3 }, { count: 1, msgId: "0" }, { total: -1 }, { total: 1.2 },
      { total: 1e22, msgId: "x", likeCount: 5 }, { msgId: 1e20, count: 1 }]
      .map(data => JSON.stringify({ event: "like", data }))]) {
    assert.equal(feed.read(input), undefined);
  }
});

test("one activation per crossing, including skipped totals and replays", () => {
  const initial = updatePower(null, "reset", 0);
  const almost = updatePower(initial, 99, 10);
  assert.equal(almost.startedAt, null);
  const active = updatePower(almost, 100, 20);
  assert.deepEqual(active, { likes: 100, form: 1, manual: false, startedAt: 20 });
  assert.deepEqual(updatePower(active, 101, 30), { ...active, likes: 101 });
  for (const duplicate of [100, 99, -1, NaN, Infinity, "transform"]) {
    assert.deepEqual(updatePower(active, duplicate, 40), active);
  }
  assert.equal(updatePower(almost, 110, 50).startedAt, 50);
});

test("manual activation preserves progress and reset rearms the goal", () => {
  const manual = updatePower({ likes: 4, startedAt: null }, "transform", 0);
  assert.deepEqual(manual, { likes: 4, form: 1, manual: true, startedAt: 0 });
  assert.equal(updatePower(manual, 100, 10).startedAt, 0);
  const reset = updatePower(manual, "reset", 15);
  assert.deepEqual(reset, { likes: 0, form: 0, manual: false, startedAt: null });
  assert.equal(updatePower(reset, 100, 20).startedAt, 20);
});

test("automatic jumps, manual lock and return to the highest unlocked form", () => {
  let state = updatePower(null, "reset", 0);
  for (const [index, { goal }] of defaults.entries()) {
    assert.equal(updatePower(state, goal - 1, 1).form, index);
    state = updatePower(state, goal, 2);
    assert.equal(state.form, index + 1);
  }
  state = updatePower(null, "reset", 0);
  state = updatePower(state, 2600, 10);
  assert.equal(state.form, 4);
  state = updatePower(state, "form:2", 20);
  state = updatePower(state, 5100, 30);
  assert.deepEqual(state, { form: 2, manual: true, likes: 5100, startedAt: 20 });
  assert.equal(updatePower(state, "form:0", 35).startedAt, null);
  assert.equal(updatePower(state, "auto", 40).form, 5);
});

test("goals must increase and changes re-evaluate the same total", () => {
  const config = structuredClone(defaults);
  for (const goal of [0, -1, 5.5, NaN, 500, 501]) {
    config[0].goal = goal;
    assert.ok(!validSettings(config));
  }
  config[0].goal = 50;
  assert.ok(validSettings(config));
  const before = updatePower(updatePower(null, "reset", 0), 60, 5);
  assert.equal(updatePower(before, "settings", 6, config).form, 1);
});
