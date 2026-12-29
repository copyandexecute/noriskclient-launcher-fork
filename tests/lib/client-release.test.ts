import { test } from "node:test";
import assert from "node:assert/strict";
import { clientReleaseUrl, isVideo, releasePublishedAt, splitReleaseText } from "../../src/lib/client-release.ts";

test("links the changelog page of the release in the language of the player", () => {
  assert.equal(clientReleaseUrl("de", "26.4.7607682"), "https://norisk.gg/de/changelogs/client/26-4-7607682");
  assert.equal(clientReleaseUrl("en", "26.4.7607682"), "https://norisk.gg/changelogs/client/26-4-7607682");
});

test("an unreadable date sorts the release to the end", () => {
  assert.equal(releasePublishedAt("2026-12-28"), Date.UTC(2026, 11, 28, 12));
  assert.equal(releasePublishedAt("soon"), 0);
});

test("tells videos from pictures", () => {
  assert.equal(isVideo("https://api.norisk.gg/walk.mp4"), true);
  assert.equal(isVideo("https://api.norisk.gg/demo.gif"), false);
});

test("separates the list from the text", () => {
  assert.deepEqual(splitReleaseText("Press Ctrl+K.\n- Finds modules\n\n- Finds friends"), {
    paragraphs: ["Press Ctrl+K."],
    bullets: ["Finds modules", "Finds friends"],
  });
});
