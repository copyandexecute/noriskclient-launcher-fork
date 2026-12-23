import { test } from "node:test";
import assert from "node:assert/strict";
import { commit, redo, startHistory, undo } from "../../src/lib/edit-history.ts";

test("undo and redo walk through the changes", () => {
  const edited = commit(commit(startHistory("a"), "b"), "c");
  assert.equal(undo(edited).present, "b");
  assert.equal(undo(undo(undo(edited))).present, "a");
  assert.equal(redo(undo(edited)).present, "c");
  assert.equal(redo(edited).present, "c");
});

test("a new change after undo drops the undone ones", () => {
  const edited = commit(undo(commit(startHistory("a"), "b")), "c");
  assert.equal(redo(edited).present, "c");
  assert.equal(undo(edited).present, "a");
});
