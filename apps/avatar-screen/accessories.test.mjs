import test from "node:test";
import assert from "node:assert/strict";
import { accessoryEffects, normalizeSet } from "./accessories.mjs";

test("existing characters start unchanged and Celestial retains its original accessories", () => {
  for (const id of ["route", "robot", "kilometro-12", "potaje", "bunuelo-gangster"]) {
    assert.ok(Object.values(normalizeSet(id)).every(piece => !piece.visible));
  }
  const pieces = normalizeSet("bunuelo-celestial");
  assert.deepEqual(Object.keys(pieces).filter(key => pieces[key].visible), ["wings", "halo"]);
  assert.equal(pieces.wings.layer, "back");
  assert.equal(pieces.halo.layer, "front");
});

test("partial presets get safe defaults and cannot mutate the saved copy", () => {
  const saved = { halo: { visible: false, animated: false, scale: 500, rotation: -190, layer: "bad", x: "x" } };
  const set = normalizeSet("bunuelo-celestial", saved);
  assert.deepEqual(set.halo, { visible: false, animated: false, flipX: false, flipY: false, layer: "front", x: 0, y: 0, scale: 250, rotation: -180 });
  assert.ok(set.wings.visible);
  set.halo.visible = true;
  assert.equal(saved.halo.visible, false);
});

test("temporary accessories overlap, restart, and never persist into a preset or another avatar", () => {
  const fx = accessoryEffects(() => {});
  const base = normalizeSet("route", { glasses: { x: 23 }, beard: { visible: true } });
  const a = "piece:0000000000000001", b = "piece:0000000000000002";
  const keys = (preview = false) => fx.layers(base, preview).front.map(item => item.key);
  assert.equal(fx.run(a + ":unknown:300:0"), false);
  fx.run(a + ":glasses:500:1");
  assert.deepEqual(keys(), ["beard"]);
  assert.deepEqual(keys(true), ["glasses", "beard"]);
  fx.run(a + ":glasses:500:0");
  fx.run(b + ":glasses:500:0");
  fx.run(a);
  assert.equal(fx.layers(base).front[0].x, 23);
  assert.equal(base.glasses.visible, false);
  fx.run(a + ":hat:500:0");
  fx.clear("glasses");
  assert.deepEqual(keys(), ["hat", "beard"]);
  base.hat.visible = true;
  fx.run(a);
  assert.deepEqual(keys(), ["hat", "beard"]);
  fx.run(a + ":glasses:500:0");
  fx.clear();
  assert.deepEqual(fx.layers(normalizeSet("robot")), { front: [], back: [] });
});

test("duration expires independently of audio and respects a later edit", async () => {
  const pieces = normalizeSet("route");
  const fx = accessoryEffects(() => {});
  fx.run("piece:0000000000000001:hat:100:0");
  fx.run("piece:0000000000000002:glasses:100:0");
  pieces.glasses.visible = true;
  await new Promise(resolve => setTimeout(resolve, 140));
  assert.deepEqual(fx.layers(pieces).front.map(item => item.key), ["glasses"]);
});
