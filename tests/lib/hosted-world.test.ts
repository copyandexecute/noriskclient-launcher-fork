import { test } from "node:test";
import assert from "node:assert/strict";
import { findHostedWorld, profilesForVersion } from "../../src/lib/hosted-world.ts";

test("the address of a hosted world is found in a message", () => {
  assert.equal(findHostedWorld("abcde.alpha.norisk.space"), "abcde.alpha.norisk.space");
  assert.equal(findHostedWorld("Komm rauf: abcde.eu-1.edge.norisk.space!"), "abcde.eu-1.edge.norisk.space");
  assert.equal(findHostedWorld("join (A1b2c.EU-1.hw.norisk.space)."), "a1b2c.eu-1.hw.norisk.space");
  assert.equal(findHostedWorld("abcde.alpha.norisk.space:25565"), "abcde.alpha.norisk.space");
});

test("other addresses are left alone", () => {
  for (const text of [
    "",
    "norisk.space",
    "testserver.norisk.space",
    "myserver.edge.norisk.space",
    "abcde.alpha.norisk.space.example.net",
    "abcde.alpha.norisk.spaces",
    "mc.example.net",
  ]) {
    assert.equal(findHostedWorld(text), null, text);
  }
});

test("profiles with the version of the world come first, the rest keeps its order", () => {
  const profiles = ["1.21.1", "1.21.11", "1.20.1", "1.21.11"].map((game_version, id) => ({ id, game_version }));
  assert.deepEqual(profilesForVersion(profiles, "1.21.11").map((p) => p.id), [1, 3, 0, 2]);
  assert.deepEqual(profilesForVersion(profiles, null).map((p) => p.id), [0, 1, 2, 3]);
});
