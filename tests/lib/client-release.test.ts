import { test } from "node:test";
import assert from "node:assert/strict";
import { clientReleaseUrl, releasePublishedAt } from "../../src/lib/client-release.ts";

test("links the changelog page of the release in the language of the player", () => {
  assert.equal(clientReleaseUrl("de", "26.4.7607682"), "https://norisk.gg/de/changelogs/client/26-4-7607682");
  assert.equal(clientReleaseUrl("en", "26.4.7607682"), "https://norisk.gg/changelogs/client/26-4-7607682");
});

test("an unreadable date sorts the release to the end", () => {
  assert.equal(releasePublishedAt("2026-12-28"), Date.UTC(2026, 11, 28, 12));
  assert.equal(releasePublishedAt("soon"), 0);
});
