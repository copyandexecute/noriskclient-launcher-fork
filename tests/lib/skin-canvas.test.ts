import { test } from "node:test";
import assert from "node:assert/strict";
import {
  changeVariant,
  fillArea,
  hexToRgba,
  paintLine,
  partFaces,
  partRegion,
  readPixel,
  rgbaToHex,
  toEditablePixels,
  type Rgba,
} from "../../src/lib/skin-canvas.ts";

const RED: Rgba = [255, 0, 0, 255];
const BLUE: Rgba = [0, 0, 255, 255];
const CLEAR: Rgba = [0, 0, 0, 0];
const blank = () => toEditablePixels(new Uint8ClampedArray(64 * 64 * 4), 64);

test("a quick stroke leaves no gaps", () => {
  const pixels = blank();
  paintLine(pixels, partFaces("head", "base", "classic"), { x: 8, y: 8 }, { x: 15, y: 15 }, 1, RED);
  for (let step = 8; step < 16; step++) assert.deepEqual(readPixel(pixels, { x: step, y: step }), RED);
});

test("a wide brush does not paint outside the selected body part", () => {
  const pixels = blank();
  paintLine(pixels, partFaces("rightLeg", "base", "classic"), { x: 15, y: 20 }, { x: 15, y: 20 }, 3, RED);
  assert.deepEqual(readPixel(pixels, { x: 15, y: 20 }), RED);
  assert.deepEqual(readPixel(pixels, { x: 16, y: 20 }), CLEAR);
  assert.deepEqual(readPixel(pixels, { x: 15, y: 19 }), CLEAR);
});

test("filling stops at other colors and at the edge of the face", () => {
  const pixels = blank();
  const faces = partFaces("head", "base", "classic");
  paintLine(pixels, faces, { x: 12, y: 8 }, { x: 12, y: 15 }, 1, BLUE);
  fillArea(pixels, faces, { x: 9, y: 9 }, RED);
  assert.deepEqual(readPixel(pixels, { x: 11, y: 15 }), RED);
  assert.deepEqual(readPixel(pixels, { x: 12, y: 9 }), BLUE);
  assert.deepEqual(readPixel(pixels, { x: 13, y: 9 }), CLEAR);
  assert.deepEqual(readPixel(pixels, { x: 7, y: 9 }), CLEAR);
});

test("changing the model keeps the arm art on its faces", () => {
  const pixels = blank();
  const classic = partFaces("leftArm", "base", "classic");
  fillArea(pixels, classic, classic.back, RED);
  const slim = changeVariant(pixels, "classic", "slim");
  assert.deepEqual(readPixel(slim, partFaces("leftArm", "base", "slim").back), RED);
  const region = partRegion("leftArm", "base", "slim");
  assert.deepEqual(readPixel(slim, { x: region.x + region.width, y: region.y + 4 }), CLEAR);
  const back = changeVariant(slim, "slim", "classic");
  assert.deepEqual(readPixel(back, { x: classic.back.x + 3, y: classic.back.y }), RED);
});

test("an old 64x32 skin gets mirrored left limbs", () => {
  const image = blank();
  const right = partFaces("rightArm", "base", "classic");
  paintLine(image, right, right.front, right.front, 1, RED);
  paintLine(image, right, right.right, right.right, 1, BLUE);
  const pixels = toEditablePixels(image.slice(0, 64 * 32 * 4), 32);
  const left = partFaces("leftArm", "base", "classic");
  assert.deepEqual(readPixel(pixels, { x: left.front.x + 3, y: left.front.y }), RED);
  assert.deepEqual(readPixel(pixels, { x: left.left.x + 3, y: left.left.y }), BLUE);
});

test("colors survive the way to hex and back", () => {
  assert.equal(rgbaToHex(hexToRgba("#0A5bFF")), "#0A5BFF");
});
