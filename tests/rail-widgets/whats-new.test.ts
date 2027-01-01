import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { changelogFile, whatsNew } from "../../src/components/ads/widgets/whats-new.ts";

test("lists only the new features of a release", () => {
  const changelog = [
    "## Launcher Changelog v1.0.0",
    "### ✨ New Features",
    "#### Clips",
    "- **Clips on Linux** - Record clips - and share them",
    "- **Trim**",
    "### 🐛 Bug Fixes",
    "- **Crash** - No longer happens",
  ].join("\r\n");
  assert.deepEqual(whatsNew(changelog), [
    { title: "Clips on Linux", text: "Record clips - and share them" },
    { title: "Trim", text: "" },
  ]);
});

test("falls back to every entry when a release has no new features", () => {
  assert.deepEqual(whatsNew("### 🔒 Security\n- **Protection** - Safer start\n"), [
    { title: "Protection", text: "Safer start" },
  ]);
});

test("a beta shows the notes of the release it leads to", () => {
  assert.equal(changelogFile("0.6.33-beta.5"), "0.6.33.md");
  assert.equal(changelogFile("0.6.32"), "0.6.32.md");
});

test("the newest changelog in the repo has something to show", () => {
  const folder = new URL("../../changelogs/", import.meta.url);
  const newest = readdirSync(folder)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .at(-1)!;
  assert.notEqual(whatsNew(readFileSync(new URL(newest, folder), "utf8")).length, 0, newest);
});
