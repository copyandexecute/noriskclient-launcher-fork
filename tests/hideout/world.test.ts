import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSnapshot } from "../../src/features/hideout/world.ts";

const STONE = { state: "stone", collides: true, full: true, fluid: false, light: 0 };
const AIR = { state: "air", collides: false, full: false, fluid: false, light: 0 };

function snapshot(runs: number[], extra = {}): Uint8Array {
  const header = new TextEncoder().encode(
    JSON.stringify({ size: 2, height: 2, palette: [AIR, STONE], furniture: [], signs: [], ...extra }),
  );
  const bytes = new Uint8Array(4 + header.length + runs.length);
  new DataView(bytes.buffer).setUint32(0, header.length, true);
  bytes.set(header, 4);
  bytes.set(runs, 4 + header.length);
  return bytes;
}

test("cells go x first, then z, then y", () => {
  const world = parseSnapshot(snapshot([1, 1, 0, 4, 1, 3]));
  assert.equal(world.get(0, 0, 0).state, "stone");
  assert.equal(world.get(1, 0, 0).state, "air");
  assert.equal(world.get(0, 1, 0).state, "air");
  assert.equal(world.get(1, 1, 0).state, "stone");
  assert.equal(world.get(-1, 0, 0).state, "air");
});

test("a snapshot that is too short is refused", () => {
  assert.throws(() => parseSnapshot(snapshot([1, 3])));
});

test("new blocks join the palette and signs go with their block", () => {
  const sign = { at: [0, 0, 0], front: ["hi", "", "", ""], back: ["", "", "", ""] };
  const world = parseSnapshot(snapshot([0, 8], { signs: [sign] }));
  assert.equal(world.signs.size, 1);
  world.set(0, 0, 0, { ...STONE, state: "dirt" });
  assert.equal(world.get(0, 0, 0).state, "dirt");
  assert.equal(world.signs.size, 0);
});
