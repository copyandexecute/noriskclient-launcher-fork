import { test } from "node:test";
import assert from "node:assert/strict";
import { sharedScreenshots } from "../../src/lib/shared-screenshots.ts";
import type { OwnShare, SharedMedium } from "../../src/services/share-service.ts";

const share = (slug: string, createdAt: number, media: SharedMedium[]): OwnShare => ({
  slug,
  pageUrl: `https://norisk.gg/share/screenshot/${slug}`,
  createdAt,
  media,
});

test("only screenshots are listed, newest first", () => {
  const shares = [
    share("old", 1, [{ kind: "image", url: "old.png" }]),
    share("clip", 2, [{ kind: "video", url: "clip.mp4", previewUrl: "clip.jpg" }]),
    share("log", 3, [{ kind: "text", url: "log.txt" }]),
    share("empty", 4, []),
    share("new", 5, [{ kind: "image", url: "new.png" }]),
  ];
  assert.deepEqual(sharedScreenshots(shares).map(({ slug }) => slug), ["new", "old"]);
});

test("a screenshot without a preview shows the full picture", () => {
  const shares = [
    share("a", 2, [{ kind: "image", url: "a.png", previewUrl: "a.jpg" }]),
    share("b", 1, [{ kind: "image", url: "b.png", previewUrl: null }]),
  ];
  assert.deepEqual(sharedScreenshots(shares).map(({ previewUrl }) => previewUrl), ["a.jpg", "b.png"]);
});
