import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CAPE_TAGS,
  MAX_TAGS_PER_CAPE,
  type CapeTag,
  findCapeTag,
  knownCapeTags,
  toggleCapeTag,
} from "../../src/lib/cape-tags.ts";

const german: Partial<Record<CapeTag, string>> = { nature: "Natur", animals: "Tiere" };
const labelOf = (tag: CapeTag) => german[tag] ?? tag;

test("a tag is found by its name and by its label in the language of the player", () => {
  assert.equal(findCapeTag("nature", labelOf), "nature");
  assert.equal(findCapeTag("  NATUR ", labelOf), "nature");
  assert.equal(findCapeTag("tiere", labelOf), "animals");
});

test("anything else stays a search for a player", () => {
  assert.equal(findCapeTag("Natur_Fan", labelOf), undefined);
  assert.equal(findCapeTag("", labelOf), undefined);
});

test("a cape takes only a few tags, and each can be taken off again", () => {
  const full = CAPE_TAGS.slice(0, MAX_TAGS_PER_CAPE);
  assert.deepEqual(toggleCapeTag(full, "seasonal"), full);
  assert.deepEqual(toggleCapeTag(["anime", "nature"], "anime"), ["nature"]);
});

test("tags this launcher does not know are not shown", () => {
  assert.deepEqual(knownCapeTags(["nature", "added-later"]), ["nature"]);
  assert.deepEqual(knownCapeTags(undefined), []);
});
