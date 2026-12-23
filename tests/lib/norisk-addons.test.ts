import { test } from "node:test";
import assert from "node:assert/strict";
import { addonProjectIds } from "../../src/lib/norisk-addons.ts";

test("lists every addon of the team once", () => {
  assert.deepEqual(addonProjectIds({ modrinth_project_ids: ["AANobbMI", "YL57xq9U", "AANobbMI"] }), ["AANobbMI", "YL57xq9U"]);
});

test("leaves out entries that are not a Modrinth project id", () => {
  assert.deepEqual(addonProjectIds({ modrinth_project_ids: ["sodium", 12, null, 'a"],["b', "AANobbMI"] }), ["AANobbMI"]);
});

test("lists nothing without a usable flag", () => {
  for (const value of [null, undefined, "AANobbMI", [], {}, { modrinth_project_ids: "AANobbMI" }]) {
    assert.deepEqual(addonProjectIds(value), []);
  }
});
