import assert from "node:assert/strict";
import { test } from "node:test";
import { skinAreaOnTexture, skinFillsModel } from "../../src/lib/cosmetics/custom-texture.ts";

test("a skin replaces the texture of a model that only shows a player", () => {
  assert.equal(skinFillsModel({ width: 64, height: 64 }), true);
  assert.equal(skinFillsModel({ width: 16, height: 16 }), true);
});

test("a model with more than a player keeps the rest of its texture", () => {
  const model = { width: 128, height: 64 };
  assert.equal(skinFillsModel(model), false);
  assert.deepEqual(skinAreaOnTexture(model, { width: 128, height: 64 }), { width: 64, height: 64 });
});

test("the skin grows with a texture in higher resolution", () => {
  assert.deepEqual(skinAreaOnTexture({ width: 128, height: 64 }, { width: 512, height: 256 }), { width: 256, height: 256 });
});
