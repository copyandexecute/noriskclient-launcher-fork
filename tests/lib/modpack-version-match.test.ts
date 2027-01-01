import { test } from "node:test";
import assert from "node:assert/strict";
import { findModpackVersionForProfile } from "../../src/utils/modpack-version-match.ts";
import type { Profile } from "../../src/types/profile.ts";
import type { UnifiedVersion } from "../../src/types/unified.ts";

const profile = { game_version: "1.21.11", loader: "fabric" } as Profile;

const version = (id: string, overrides: Partial<UnifiedVersion> = {}): UnifiedVersion =>
  ({
    id,
    game_versions: ["1.21.11"],
    loaders: ["fabric"],
    release_type: "release",
    date_published: "2026-01-01T00:00:00Z",
    ...overrides,
  }) as UnifiedVersion;

test("a modpack for another Minecraft version or loader is not offered", () => {
  const versions = [
    version("old", { game_versions: ["1.20.1"] }),
    version("neo", { loaders: ["neoforge"] }),
  ];
  assert.equal(findModpackVersionForProfile(profile, versions), null);
});

test("the newest release wins over a newer beta", () => {
  const versions = [
    version("release-1"),
    version("beta", { release_type: "beta", date_published: "2026-03-01T00:00:00Z" }),
    version("release-2", { date_published: "2026-02-01T00:00:00Z" }),
  ];
  assert.equal(findModpackVersionForProfile(profile, versions)?.id, "release-2");
});

test("a pack without a named loader is still offered", () => {
  assert.equal(findModpackVersionForProfile(profile, [version("x", { loaders: [] })])?.id, "x");
});
