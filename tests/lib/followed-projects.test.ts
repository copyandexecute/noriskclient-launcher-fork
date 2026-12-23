import { test } from "node:test";
import assert from "node:assert/strict";
import { findNews, type FollowedProject, type FollowRule } from "../../src/lib/followed-projects.ts";

const project = (rule: FollowRule) =>
  ({ id: "1", source: "Modrinth", title: "Sodium", projectType: "mod", iconUrl: null, rule, knownUntil: "2026-12-10T00:00:00Z" }) as unknown as FollowedProject;

const version = (id: string, day: string, release_type: string, game_versions: string[]) =>
  ({ id, date_published: `2026-12-${day}T00:00:00Z`, release_type, game_versions }) as never;

const versions = [
  version("old", "09", "release", ["26.3"]),
  version("release", "11", "release", ["26.3"]),
  version("beta", "12", "beta", ["26.4"]),
];

test("the newest version since following is reported", () => {
  assert.equal(findNews(project({ kind: "all" }), versions, "off")?.id, "beta");
});

test("betas stay quiet when only finished versions are wanted", () => {
  assert.equal(findNews(project({ kind: "release" }), versions, "all")?.id, "release");
  assert.equal(findNews(project({ kind: "release" }), versions.slice(0, 1), "all"), null);
});

test("waiting for a Minecraft version ignores every other version", () => {
  assert.equal(findNews(project({ kind: "gameVersion", gameVersion: "26.4" }), versions, "off")?.id, "beta");
  assert.equal(findNews(project({ kind: "gameVersion", gameVersion: "27.1" }), versions, "all"), null);
});

test("projects without an own choice use the general one", () => {
  assert.equal(findNews(project({ kind: "general" }), versions, "release")?.id, "release");
  assert.equal(findNews(project({ kind: "general" }), versions, "off"), null);
});
