import test from "node:test";
import assert from "node:assert/strict";
import { libraryKey, transformations, validSequence } from "./transformations.mjs";
import { defaults, likesId, studioSequences } from "./likes.mjs";

const coins = { id: "tips", name: "Monedas", event: "coins",
  phases: [10, 20, 30].map(goal => ({ form: "custom-" + goal, goal })) };

test("migrate legacy settings, save multiple definitions, reload with fresh counters", () => {
  const legacy = structuredClone(defaults);
  legacy[0] = { ...legacy[0], goal: 42, lightning: true };
  const values = new Map([["avatar-studio-power-v1", JSON.stringify(legacy)]]);
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const engine = transformations(studioSequences(storage));
  assert.equal(engine.input(likesId, { event: "likes", total: 42 }, 5).current.lightning, true);
  engine.put(coins, 6);
  engine.dispatch("tips", "form:2", 7);
  engine.save(storage);
  assert.deepEqual(JSON.parse(values.get(libraryKey))[1], coins);
  assert.deepEqual(JSON.parse(values.get("avatar-studio-power-v1")), legacy);
  const restored = transformations(studioSequences(storage));
  assert.equal(restored.read(likesId).nextGoal, 42);
  assert.equal(restored.read(likesId).total, 0);
  assert.equal(restored.read("tips").manual, false);
  assert.equal(restored.read("tips").nextGoal, 10);
});

test("independent totals, jumping, replay, manual lock, rebase and reset by ID", () => {
  const engine = transformations([coins, { ...coins, id: "other", event: "visits" }]);
  const first = engine.input("tips", { event: "coins", total: 32 }, 1);
  assert.equal(first.current.form, "custom-30");
  assert.equal(first.nextGoal, null);
  engine.input("tips", { event: "visits", total: 90 }, 2);
  engine.input("tips", { event: "coins", total: 12 }, 3);
  engine.dispatch("other", "form:1", 4);
  const manual = engine.input("other", { event: "visits", total: 25 }, 5);
  assert.equal(manual.phase, 1);
  assert.equal(manual.startedAt, 4);
  assert.deepEqual(engine.read("tips"), first);
  assert.equal(engine.dispatch("tips", "reset", 6).total, 0);
  assert.deepEqual(engine.read("other"), manual);
  assert.equal(engine.dispatch("other", "auto", 7).phase, 2);
  engine.dispatch("other", "form:3", 8);
  assert.equal(engine.dispatch("other", "rebase", 9).phase, 3);
  assert.equal(engine.read("other").total, 0);
});

test("editable thresholds and arbitrary phase counts, without mutable aliases", () => {
  const engine = transformations([coins]);
  engine.dispatch("tips", 12, 1);
  const phases = Array.from({ length: 8 }, (_, i) => ({ goal: i + 1, form: "new" }));
  engine.put({ ...coins, phases }, 2);
  phases[7].goal = 100;
  assert.equal(engine.read("tips").phase, 8);
  assert.equal(engine.read("tips").current.goal, 8);
  assert.equal(engine.dispatch("tips", "form:7", 3).phase, 7);
  for (const goal of [0, 1.5, 10, 31, Infinity]) {
    const bad = structuredClone(coins);
    bad.phases[1].goal = goal;
    assert.equal(validSequence(bad), false);
  }
});

test("concurrent sources, tie order, priority, manual, independent reset and replay", () => {
  const make = (id, event, goals) => ({ id, name: id, event, unit: event, platform: "TikTok",
    priority: 1, phases: goals.map(goal => ({ goal, form: "gold" })) });
  const a = make("a", "likes", [1000, 5000, 10000]);
  const b = make("b", "coins", [100, 500, 1000]);
  const c = { ...a, id: "c", priority: 0 };
  const engine = transformations([a, b, c]);
  engine.receive("TikTok", "likes", "room", 5000, 1);
  engine.receive("TikTok", "coins", "room", 1000, 1);
  assert.equal(engine.read("a").nextGoal, 10000);
  assert.equal(engine.read("b").phase, 3);
  assert.equal(engine.winner([a, b, c]), "a");
  assert.equal(engine.winner([b, a, c]), "b");
  a.priority = 2;
  engine.put(a, 2);
  assert.equal(engine.winner([b, a, c]), "a");
  engine.dispatch("b", "form:0", 3);
  assert.equal(engine.winner([a, b, c]), "b");
  engine.dispatch("a", "reset", 4);
  for (const n of [5000, 4500, 5010]) engine.receive("TikTok", "likes", "room", n, 5);
  assert.equal(engine.read("a").total, 10);
  assert.equal(engine.read("c").total, 5010);
  assert.equal(engine.read("b").total, 1000);
  engine.receive("TikTok", "likes", "next", 17, 6);
  assert.equal(engine.read("a").total, 17);
  b.enabled = false;
  engine.put(b, 7);
  assert.equal(engine.winner([b, a, c]), undefined);
  engine.put({ ...a, platform: "Kick", event: "amount", unit: "EUR" }, 8);
  engine.receive("Kick", "messages", "chat", 1000, 9);
  engine.receive("Kick", "amount", "chat", 1000, 9);
  assert.equal(engine.read("a").total, 0);
});

test("saved order can omit the migrated sequence without resurrecting it", () => {
  let data;
  const storage = { setItem: (_, value) => data = value, getItem: () => data };
  const engine = transformations([...studioSequences(storage), coins]);
  engine.remove(likesId);
  engine.save(storage, [coins.id]);
  assert.deepEqual(studioSequences(storage), [coins]);
});
