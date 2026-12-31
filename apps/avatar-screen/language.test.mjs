import test from "node:test";
import assert from "node:assert/strict";
import en from "./en.mjs";
import es from "./es.mjs";
import { readFavorites } from "./favorites.mjs";

test("Both dictionaries provide the same keys and placeholders", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(es).sort());
  const fields = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
  for (const key of Object.keys(en)) {
    assert.ok(es[key].trim() && en[key].trim(), key);
    assert.deepEqual(fields(es[key]), fields(en[key]), key);
  }
});

test("Favorites discard unknown IDs, duplicates and entries beyond six", () => {
  const kinds = ["wave", "zoom", "nod", "shake", "gaming", "laptop", "crash"];
  const load = data => readFavorites({ getItem: () => JSON.stringify(data) }, kinds);
  assert.deepEqual(load(["wave", "wave", "unknown"]), ["wave"]);
  assert.deepEqual(load(kinds), kinds.slice(0, 6));
  assert.deepEqual(load([]), []);
  assert.deepEqual(readFavorites({ getItem() { throw Error("Blocked"); } }, kinds), ["wave", "zoom", "gaming", "nod"]);
});
