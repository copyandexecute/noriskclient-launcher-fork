import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_ACCOUNT_ACCENTS, switchAccountAccent } from "../../src/lib/account-accent.ts";

test("each account gets its own colour back", () => {
  const first = switchAccountAccent<string>(NO_ACCOUNT_ACCENTS, "a", "blue");
  const toB = switchAccountAccent(first.accents, "b", "blue");
  const backToA = switchAccountAccent(toB.accents, "a", "red");
  const backToB = switchAccountAccent(backToA.accents, "b", backToA.color);

  assert.equal(backToA.color, "blue");
  assert.equal(backToB.color, "red");
});

test("an account without a colour keeps the one on screen", () => {
  const { color } = switchAccountAccent({ ownerId: "a", colors: {} }, "b", "green");
  assert.equal(color, "green");
});

test("turning it on again keeps the colour on screen over an older saved one", () => {
  const { accents, color } = switchAccountAccent({ ownerId: null, colors: { a: "blue", b: "red" } }, "a", "green");
  assert.equal(color, "green");
  assert.equal(accents.colors.b, "red");
});
