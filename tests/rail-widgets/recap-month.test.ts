import { test } from "node:test";
import assert from "node:assert/strict";
import { hasOlderMonth, recapMonth } from "../../src/components/ads/widgets/recap-month.ts";

test("covers the whole current month", () => {
  const { from, to } = recapMonth(new Date(2026, 1, 28, 23, 59), 0);
  assert.deepEqual([from, to], [new Date(2026, 1, 1), new Date(2026, 2, 1)]);
});

test("steps back over the turn of the year without skipping short months", () => {
  assert.deepEqual(recapMonth(new Date(2026, 0, 31), 1).from, new Date(2025, 11, 1));
  assert.deepEqual(recapMonth(new Date(2026, 2, 31), 1).from, new Date(2026, 1, 1));
});

test("goes back only as far as there are sessions", () => {
  const month = recapMonth(new Date(2026, 5, 15), 0);
  assert.equal(hasOlderMonth(month, null), false);
  assert.equal(hasOlderMonth(month, new Date(2026, 5, 1).getTime()), false);
  assert.equal(hasOlderMonth(month, new Date(2026, 4, 31, 23, 59).getTime()), true);
});
