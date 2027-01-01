import assert from "node:assert/strict";
import { test } from "node:test";
import { leaveOut, takeAlong } from "../../src/lib/server-mods.ts";
import type { ServerModChoice } from "../../src/types/profile.ts";

const mod = (file_name: string, needs: string[] = []): ServerModChoice => ({
  file_name,
  name: file_name,
  reason: "client_only_mod",
  left_out: true,
  needs,
});

test("taking a mod along also takes the left out mods it needs", () => {
  const mods = [mod("minimap.jar", ["ui.jar"]), mod("ui.jar", ["base.jar"]), mod("base.jar"), mod("zoom.jar")];
  assert.deepEqual([...takeAlong(mods, new Set(), "minimap.jar")].sort(), ["base.jar", "minimap.jar", "ui.jar"]);
});

test("mods that need each other do not loop", () => {
  const mods = [mod("a.jar", ["b.jar"]), mod("b.jar", ["a.jar"])];
  assert.deepEqual([...takeAlong(mods, new Set(), "a.jar")].sort(), ["a.jar", "b.jar"]);
});

test("leaving a mod out keeps the others", () => {
  assert.deepEqual([...leaveOut(new Set(["a.jar", "b.jar"]), "a.jar")], ["b.jar"]);
});
