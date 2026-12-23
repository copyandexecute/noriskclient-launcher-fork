import { test } from "node:test";
import assert from "node:assert/strict";
import { findActivity, newestActivity, type CreatorRule, type FollowedCreator } from "../../src/lib/followed-creators.ts";
import type { ModrinthProject } from "../../src/types/modrinth.ts";

const creator = (rule: CreatorRule): FollowedCreator =>
  ({ id: "1", name: "Dev", avatarUrl: null, rule, knownUntil: "2026-12-10T00:00:00Z" });

const project = (id: string, released: string, updated: string, approved: string | null = null) =>
  ({ id, published: `2026-${released}T00:00:00Z`, approved: approved && `2026-${approved}T00:00:00Z`, updated: `2026-${updated}T00:00:00Z` }) as ModrinthProject;

const projects = [
  project("quiet", "01-01", "12-09"),
  project("updated", "01-01", "12-11"),
  project("released", "12-12", "12-13"),
  project("approved-late", "12-01", "12-02", "12-14"),
];

const ids = (rule: CreatorRule, general: "all" | "projects" | "updates" | "off" = "off") => {
  const { released, updated } = findActivity(creator(rule), projects, general);
  return [released.map((entry) => entry.id), updated.map((entry) => entry.id)];
};

test("a new project is told apart from an update", () => {
  assert.deepEqual(ids("all"), [["released", "approved-late"], ["updated"]]);
});

test("only the wanted kind is reported", () => {
  assert.deepEqual(ids("projects"), [["released", "approved-late"], []]);
  assert.deepEqual(ids("updates"), [[], ["updated"]]);
});

test("creators without an own choice use the general one", () => {
  assert.deepEqual(ids("general", "updates"), [[], ["updated"]]);
  assert.deepEqual(ids("general", "off"), [[], []]);
});

test("the newest activity counts approvals and updates", () => {
  assert.equal(newestActivity(projects), "2026-12-14T00:00:00.000Z");
  assert.equal(newestActivity([]), null);
});
