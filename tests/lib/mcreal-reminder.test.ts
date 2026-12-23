import { test } from "node:test";
import assert from "node:assert/strict";
import { minutesToPost } from "../../src/lib/mcreal-reminder.ts";

const NOW = 1_798_050_000_000;

test("tells how many minutes are left to post", () => {
  assert.equal(minutesToPost(NOW + 15 * 60_000, 0, NOW), 15);
  assert.equal(minutesToPost(NOW + 30_000, 0, NOW), 1);
});

test("reminds once per McReal, also after connecting again", () => {
  const closesAt = NOW + 15 * 60_000;
  assert.equal(minutesToPost(closesAt, closesAt, NOW + 60_000), null);
});

test("stays quiet when the time is over or unreadable", () => {
  assert.equal(minutesToPost(NOW, 0, NOW), null);
  assert.equal(minutesToPost("soon", 0, NOW), null);
  assert.equal(minutesToPost(null, 0, NOW), null);
});
