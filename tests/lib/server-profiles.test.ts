import assert from "node:assert/strict";
import { test } from "node:test";
import { fitsServer, fittingProfiles, hasOtherPackVersion, recommendedVersion } from "../../src/lib/server-profiles.ts";
import type { ModrinthServer, ModrinthServerContent } from "../../src/types/modrinth-servers.ts";

const server = (content: ModrinthServerContent) => ({ content, game_versions: ["1.21.1"] }) as ModrinthServer;
const profile = (gameVersion: string, projectId?: string, versionId = "v1") => ({
  game_version: gameVersion,
  modpack_info: projectId
    ? { source: { source: "modrinth" as const, project_id: projectId, version_id: versionId } }
    : null,
});

const vanilla = server({
  kind: "vanilla",
  supported_game_versions: ["1.21.10", "1.21.11"],
  recommended_game_version: "1.21.11",
});
const modded = server({ kind: "modpack", project_id: "pack", version_id: "v1", project_name: null, project_icon: null });

test("a server without a modpack accepts every profile with a supported version", () => {
  assert.equal(fitsServer(profile("1.21.10"), vanilla), true);
  assert.equal(fitsServer(profile("1.8.9"), vanilla), false);
});

test("a server with a modpack accepts only profiles made from that modpack", () => {
  assert.equal(fitsServer(profile("1.21.1", "pack"), modded), true);
  assert.equal(fitsServer(profile("1.21.1", "other"), modded), false);
  assert.equal(fitsServer(profile("1.21.1"), modded), false);
});

test("notices another version of the modpack", () => {
  assert.equal(hasOtherPackVersion(profile("1.21.1", "pack", "v0"), modded), true);
  assert.equal(hasOtherPackVersion(profile("1.21.1", "pack"), modded), false);
  assert.equal(hasOtherPackVersion(profile("1.21.1", "other", "v0"), modded), false);
});

test("names the recommended version", () => {
  assert.equal(recommendedVersion(vanilla), "1.21.11");
  assert.equal(recommendedVersion(modded), "1.21.1");
});

test("puts the best match first and keeps the order of the rest", () => {
  const versions = ["1.21.10", "1.8.9", "1.21.11"].map((version) => profile(version));
  assert.deepEqual(fittingProfiles(versions, vanilla).map((entry) => entry.game_version), ["1.21.11", "1.21.10"]);

  const packs = [profile("1.21.1", "pack", "v0"), profile("1.21.1", "pack", "v1")];
  assert.deepEqual(fittingProfiles(packs, modded), [packs[1], packs[0]]);
});
