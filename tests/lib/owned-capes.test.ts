import assert from "node:assert/strict";
import { test } from "node:test";
import { collectOwnedCapes, OWNED_CAPES_PAGE_SIZE } from "../../src/lib/owned-capes.ts";
import type { CapeReviewState, CosmeticCape, OwnedCapesResponse } from "../../src/types/noriskCapes.ts";

type OwnedCape = { id: string; state: CapeReviewState };

const capes = (count: number, state: CapeReviewState, prefix: string): OwnedCape[] =>
  Array.from({ length: count }, (_, index) => ({ id: `${prefix}${index}`, state }));

const backendWith = (owned: OwnedCape[]) => async (page: number, limit: number) => {
  const response: Partial<OwnedCapesResponse> = {};
  for (const { id, state } of owned.slice((page - 1) * limit, page * limit)) {
    (response[state] ??= []).push({ _id: id } as CosmeticCape);
  }
  return response;
};

test("accepted capes behind many declined ones are found and come first", async () => {
  const owned = [...capes(60, "DENIED", "denied"), ...capes(1, "IN_REVIEW", "review"), ...capes(2, "ACCEPTED", "accepted")];
  const ids = (await collectOwnedCapes(backendWith(owned))).map((cape) => cape._id);
  assert.equal(ids.length, 63);
  assert.deepEqual(ids.slice(0, 4), ["accepted0", "accepted1", "review0", "denied0"]);
});

test("more capes than fit on one page are all loaded", async () => {
  const owned = [...capes(OWNED_CAPES_PAGE_SIZE, "DENIED", "denied"), ...capes(3, "ACCEPTED", "accepted")];
  assert.equal((await collectOwnedCapes(backendWith(owned))).length, OWNED_CAPES_PAGE_SIZE + 3);
});

test("a backend that ignores the page does not keep the launcher loading", async () => {
  const samePage = backendWith(capes(OWNED_CAPES_PAGE_SIZE, "ACCEPTED", "accepted"));
  assert.equal((await collectOwnedCapes((_, limit) => samePage(1, limit))).length, OWNED_CAPES_PAGE_SIZE);
});

test("a player without capes gets an empty list", async () => {
  assert.deepEqual(await collectOwnedCapes(backendWith([])), []);
});
