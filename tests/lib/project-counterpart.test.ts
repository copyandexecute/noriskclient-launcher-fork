import assert from "node:assert/strict";
import { test } from "node:test";
import { hasSameName, shareAuthor } from "../../src/utils/project-counterpart.ts";

test("the same project is recognised by its slug or its title", () => {
  const sodium = { title: "Sodium", slug: "sodium" };
  assert.ok(hasSameName(sodium, { title: "Sodium Renderer", slug: "Sodium" }));
  assert.ok(hasSameName({ title: "Jade 🔍", slug: "jade-1" }, { title: "Jade", slug: "jade" }));
  assert.ok(hasSameName({ title: "Example (Fabric/Forge)", slug: "a" }, { title: "Example [NeoForge]", slug: "b" }));
  assert.ok(!hasSameName(sodium, { title: "Sodium Extra", slug: "sodium-extra" }));
});

test("titles without letters are compared as they are", () => {
  assert.ok(!hasSameName({ title: "!!!", slug: "a" }, { title: "???", slug: "b" }));
});

test("an author is recognised when the account names differ slightly", () => {
  assert.ok(shareAuthor(["IMS", "jellysquid3"], ["JellySquid"]));
  assert.ok(shareAuthor(["thexaero"], ["xaero96"]));
});

test("projects of different authors do not belong together", () => {
  assert.ok(!shareAuthor(["mezz"], ["someone"]));
  assert.ok(!shareAuthor(["Tim"], ["Timothy"]));
  assert.ok(!shareAuthor(["---"], ["___"]));
  assert.ok(!shareAuthor([], []));
});
