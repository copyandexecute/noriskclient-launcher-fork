import { test } from "node:test";
import assert from "node:assert/strict";
import { readableInk } from "../../src/lib/color.ts";

test("text on dark and medium accent colors is white", () => {
  assert.equal(readableInk("#1e3a8a"), "#ffffff");
  assert.equal(readableInk("#4f8eff"), "#ffffff");
});

test("text on bright accent colors is dark", () => {
  assert.equal(readableInk("#ffe600"), "#0b0c10");
  assert.equal(readableInk("#ffffff"), "#0b0c10");
});
