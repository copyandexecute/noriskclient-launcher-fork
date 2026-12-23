import { test } from "node:test";
import assert from "node:assert/strict";
import { appendUpdate, findLastUndoable, rememberUpdatedItem, type AppliedUpdate } from "../../src/lib/mod-update-undo.ts";

const mod = (id: string | null, filename: string, versionId: string) =>
  ({ id, filename, modrinth_info: { project_id: "sodium", version_id: versionId, name: "", version_number: "" } }) as any;
const version = (id: string) => ({ id, project_id: "sodium", source: "Modrinth" }) as any;
const update = (id: string | null, from: string, to: string, profileId = "p"): AppliedUpdate => ({
  profileId,
  contentType: "Mod",
  items: rememberUpdatedItem(mod(id, `${from}.jar`, from), `${to}.jar`, version(to)),
});
const previousVersions = (updates: AppliedUpdate[], items: any[]) =>
  findLastUndoable(updates, "p", "Mod", items)?.items.map(({ updated }) => updated.previousVersionId) ?? [];

test("an updated mod can go back to the version it had", () => {
  assert.deepEqual(previousVersions([update("a", "v1", "v2")], [mod("a", "v2.jar", "v2")]), ["v1"]);
});

test("a mod without an id is found by its new file name", () => {
  assert.deepEqual(previousVersions([update(null, "v1", "v2")], [mod(null, "v2.jar", "v2")]), ["v1"]);
  assert.deepEqual(previousVersions([update(null, "v1", "v2")], [mod(null, "other.jar", "v2")]), []);
});

test("a mod changed or removed since the update is left alone", () => {
  assert.deepEqual(previousVersions([update("a", "v1", "v2")], [mod("a", "v3.jar", "v3")]), []);
  assert.deepEqual(previousVersions([update("a", "v1", "v2")], []), []);
});

test("a mod whose previous version is unknown is not remembered", () => {
  assert.deepEqual(rememberUpdatedItem({ id: "a", filename: "old.jar" } as any, "new.jar", version("v2")), []);
});

test("several updates are undone one after the other", () => {
  const updates = [update("a", "v1", "v2"), update("a", "v2", "v3")];

  assert.deepEqual(previousVersions(updates, [mod("a", "v3.jar", "v3")]), ["v2"]);
  assert.deepEqual(previousVersions(updates.slice(0, 1), [mod("a", "v2.jar", "v2")]), ["v1"]);
});

test("an update of another profile or content type is not offered", () => {
  const items = [mod("a", "v2.jar", "v2")];

  assert.deepEqual(previousVersions([update("a", "v1", "v2", "other")], items), []);
  assert.equal(findLastUndoable([update("a", "v1", "v2")], "p", "ShaderPack", items), null);
});

test("the oldest updates are forgotten once too many are remembered", () => {
  let updates: AppliedUpdate[] = [];
  for (let i = 0; i < 3000; i++) updates = appendUpdate(updates, update("a", `v${i}`, `v${i + 1}`));

  assert.equal(updates.length, 2000);
  assert.deepEqual(previousVersions(updates, [mod("a", "v3000.jar", "v3000")]), ["v2999"]);
});
