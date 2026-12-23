import { test } from "node:test";
import assert from "node:assert/strict";
import { isSideFilter, matchesSideFilter, type ModSides, type SideFilterKey } from "../../src/lib/mod-sides.ts";

const mods: Record<string, ModSides> = {
  sodium: { client_side: "required", server_side: "unsupported" },
  spark: { client_side: "optional", server_side: "optional" },
  chunky: { client_side: "unsupported", server_side: "required" },
  unlabelled: { client_side: "unknown", server_side: "unknown" },
};

const matching = (filter: SideFilterKey) => Object.keys(mods).filter((name) => matchesSideFilter(filter, mods[name]));

test("each side filter keeps the mods of that side", () => {
  assert.deepEqual(matching("clientOnly"), ["sodium"]);
  assert.deepEqual(matching("serverOnly"), ["chunky"]);
  assert.deepEqual(matching("clientAndServer"), ["spark"]);
  assert.deepEqual(matching("forServer"), ["spark", "chunky"]);
});

test("a mod without side information matches no side filter", () => {
  assert.equal(matchesSideFilter("forServer", undefined), false);
});

test("other filters are no side filters", () => {
  assert.equal(isSideFilter("enabled"), false);
  assert.equal(isSideFilter("toString"), false);
});
