import { test } from "node:test";
import assert from "node:assert/strict";
import { emoteLabel } from "../../src/lib/emote-label.ts";

test("turns the file name of an emote into a readable name", () => {
  assert.equal(emoteLabel("air_guitar"), "Air Guitar");
  assert.equal(emoteLabel("2d"), "2d");
});
