import { test } from "node:test";
import assert from "node:assert/strict";
import { searchPackContent } from "../../src/lib/sync-pack-search.ts";

type Pack = Parameters<typeof searchPackContent>[0];

const pack = {
  targets: [{ path: "config" }, { path: "shaderpacks" }],
  mods: [
    { id: "a", display_name: "Sodium" },
    { id: "b", display_name: "Sodium Extra" },
    { id: "c", display_name: null },
  ],
} as unknown as Pack;
const jars = ["my-sodium-addon.jar", "other.jar"];

test("an empty or blank search keeps the whole pack", () => {
  assert.deepEqual(searchPackContent(pack, jars, "  "), { ...pack, jars });
});

test("the search finds mods, local jars and folders in any case", () => {
  const found = searchPackContent(pack, jars, " SODIUM ");
  assert.deepEqual(found.mods.map((entry) => entry.id), ["a", "b"]);
  assert.deepEqual(found.jars, ["my-sodium-addon.jar"]);
  assert.deepEqual(found.targets, []);
  assert.deepEqual(searchPackContent(pack, jars, "conf").targets.map((target) => target.path), ["config"]);
});

test("a mod without a name is found by the id that is shown instead", () => {
  assert.deepEqual(searchPackContent(pack, [], "c").mods.map((entry) => entry.id), ["c"]);
});
