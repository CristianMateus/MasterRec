import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSet } from "./accessories.mjs";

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
  assert.deepEqual(set.halo, { visible: false, animated: false, layer: "front", x: 0, y: 0, scale: 250, rotation: -180 });
  assert.ok(set.wings.visible);
  set.halo.visible = true;
  assert.equal(saved.halo.visible, false);
});
