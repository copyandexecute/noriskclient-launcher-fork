import assert from "node:assert/strict";
import { test } from "node:test";
import { createScope } from "../../src/lib/account-scope.ts";

test("an answer that was asked for before the switch no longer counts", () => {
  const scope = createScope();
  const before = scope.guard();
  assert.equal(before(), true);
  scope.begin();
  assert.equal(before(), false);
  assert.equal(scope.guard()(), true);
});

test("only the latest of several quick switches counts", () => {
  const scope = createScope();
  const first = scope.begin();
  const second = scope.begin();
  assert.deepEqual([first(), second()], [false, true]);
});

test("listeners clear their data once per switch until they stop listening", () => {
  const scope = createScope();
  let cleared = 0;
  const stop = scope.onChange(() => cleared++);
  scope.begin();
  scope.begin();
  stop();
  scope.begin();
  assert.equal(cleared, 2);
});
