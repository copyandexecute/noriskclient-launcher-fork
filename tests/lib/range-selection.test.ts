import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_SELECTION, extendSelection, toggleSelected } from "../../src/lib/range-selection.ts";

const order = ["a", "b", "c", "d", "e"];

test("a click with ctrl adds one entry and a second one removes it", () => {
  const added = toggleSelected(toggleSelected(EMPTY_SELECTION, "a"), "c");
  assert.deepEqual([...added.ids], ["a", "c"]);
  assert.deepEqual([...toggleSelected(added, "a").ids], ["c"]);
});

test("a click with shift selects everything between both entries in either direction", () => {
  assert.deepEqual([...extendSelection(toggleSelected(EMPTY_SELECTION, "b"), order, "d").ids], ["b", "c", "d"]);
  assert.deepEqual([...extendSelection(toggleSelected(EMPTY_SELECTION, "d"), order, "b").ids].sort(), ["b", "c", "d"]);
});

test("a click with shift selects one entry when the first one is no longer listed", () => {
  assert.deepEqual([...extendSelection(EMPTY_SELECTION, order, "c").ids], ["c"]);
});
