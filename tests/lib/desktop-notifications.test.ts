import assert from "node:assert/strict";
import { test } from "node:test";

import { collectNewMessages, type ShownToast } from "../../src/lib/desktop-notifications.ts";

const toast = (id: string, type: ShownToast["type"], message: ShownToast["message"]): ShownToast => ({ id, type, message });

test("a message is reported once while its toast is on screen", () => {
  const reported = new Set<string>();
  const shown = [toast("1", "success", "Mod installed")];
  assert.deepEqual(collectNewMessages(shown, reported), ["Mod installed"]);
  assert.deepEqual(collectNewMessages([...shown, toast("2", "error", "No connection")], reported), ["No connection"]);
});

test("a loading toast is reported only once it is finished", () => {
  const reported = new Set<string>();
  assert.deepEqual(collectNewMessages([toast("1", "loading", "Exporting")], reported), []);
  assert.deepEqual(collectNewMessages([toast("1", "success", "Exported")], reported), ["Exported"]);
});

test("the same toast is reported again after it was gone", () => {
  const reported = new Set<string>();
  const shown = [toast("No connection", "error", "No connection")];
  collectNewMessages(shown, reported);
  collectNewMessages([], reported);
  assert.deepEqual(collectNewMessages(shown, reported), ["No connection"]);
});
