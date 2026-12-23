import { test } from "node:test";
import assert from "node:assert/strict";
import { findUndoable, rememberUpdate } from "../../src/lib/mod-update-undo.ts";

const mod = (id: string | null, filename: string, versionId: string) =>
  ({ id, filename, modrinth_info: { project_id: "sodium", version_id: versionId, name: "", version_number: "" } }) as any;
const version = (id: string) => ({ id, project_id: "sodium", source: "Modrinth" }) as any;

test("an updated mod can go back to the version it had", () => {
  const updated = rememberUpdate(mod("a", "old.jar", "v1"), "new.jar", version("v2"))!;

  const [undoable] = findUndoable([updated], [mod("a", "new.jar", "v2")]);

  assert.equal(undoable.mod.previousVersionId, "v1");
  assert.equal(undoable.item.filename, "new.jar");
});

test("a mod without an id is found by its new file name", () => {
  const updated = rememberUpdate(mod(null, "old.jar", "v1"), "new.jar", version("v2"))!;

  assert.equal(findUndoable([updated], [mod(null, "new.jar", "v2")]).length, 1);
  assert.equal(findUndoable([updated], [mod(null, "other.jar", "v2")]).length, 0);
});

test("a mod changed or removed since the update is left alone", () => {
  const updated = rememberUpdate(mod("a", "old.jar", "v1"), "new.jar", version("v2"))!;

  assert.deepEqual(findUndoable([updated], [mod("a", "newer.jar", "v3")]), []);
  assert.deepEqual(findUndoable([updated], []), []);
});

test("a mod whose previous version is unknown is not remembered", () => {
  assert.equal(rememberUpdate({ id: "a", filename: "old.jar" } as any, "new.jar", version("v2")), null);
});
