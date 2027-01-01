import { test } from "node:test";
import assert from "node:assert/strict";
import { isInGroup, splitUnusedPresets } from "../../src/lib/profile-groups.ts";

test("a group holds its profiles no matter how the group is spelled", () => {
  for (const group of ["MODPACKS", "modpacks", "Modpacks"]) {
    assert.equal(isInGroup(group, "modpacks"), true, group);
  }
  assert.equal(isInGroup("server", "server"), true);
  assert.equal(isInGroup("Bughunter", "bughunter"), true);
});

test("the NRC group holds every name NoRisk profiles ever had", () => {
  for (const group of ["NRC", "NoRiskClient", "NoRisk Client"]) {
    assert.equal(isInGroup(group, "nrc"), true, group);
  }
});

test("a profile without a group is only listed under all", () => {
  assert.equal(isInGroup(null, "all"), true);
  assert.equal(isInGroup(null, "nrc"), false);
  assert.equal(isInGroup(null, "modpacks"), false);
});

const preset = (id: string, last_played: string | null = null) => ({ id, source_standard_profile_id: id, last_played });
const own = (id: string) => ({ id, source_standard_profile_id: null, last_played: null });
const ids = (profiles: { id: string }[]) => profiles.map((profile) => profile.id);

test("unused presets are listed apart from the own profiles", () => {
  const { main, presets } = splitUnusedPresets([preset("a"), own("mine"), preset("b")], [], null);
  assert.deepEqual(ids(main), ["mine"]);
  assert.deepEqual(ids(presets), ["a", "b"]);
});

test("a played, pinned or quick start preset stays with the own profiles", () => {
  const profiles = [preset("played", "2026-01-01T00:00:00Z"), preset("pinned"), preset("quick"), preset("unused")];
  const { main, presets } = splitUnusedPresets(profiles, ["pinned"], "quick");
  assert.deepEqual(ids(main), ["played", "pinned", "quick"]);
  assert.deepEqual(ids(presets), ["unused"]);
});

test("presets are never hidden when there is nothing else to show", () => {
  const { main, presets } = splitUnusedPresets([preset("a"), preset("b")], [], "deleted");
  assert.deepEqual(ids(main), ["a", "b"]);
  assert.deepEqual(presets, []);
});
