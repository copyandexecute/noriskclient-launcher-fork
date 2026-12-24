import assert from "node:assert/strict";
import { test } from "node:test";
import { Retry } from "../../src/features/hideout/game/retry.ts";
import { heightInView, isIndoors } from "../../src/features/hideout/game/roof.ts";
import { Track } from "../../src/features/hideout/game/track.ts";
import { findUsable, seatsOf, signPages } from "../../src/features/hideout/game/usable.ts";
import type { FurnitureKind, Piece, Sign } from "../../src/features/hideout/protocol.ts";
import { HideoutWorld } from "../../src/features/hideout/world.ts";
import { blockOf, TestGrid } from "./grid.ts";

const SOFA: FurnitureKind = { id: "sofa", names: {}, cells: [[0, 0, 0], [1, 0, 0]], solid: true, seats: [[0, 0.56, 0], [1, 0.56, 0]], action: "none" };
const RADIO: FurnitureKind = { id: "radio", names: {}, cells: [[0, 0, 0]], solid: true, seats: [], action: "radio" };
const KINDS = new Map([SOFA, RADIO].map((kind) => [kind.id, kind]));

function world(furniture: Piece[] = [], signs: Sign[] = []): HideoutWorld {
  const header = { id: "a", name: "a", theme: "cave", version: 1, size: 16, height: 8, time: 0, spawn: { at: [0, 0, 0] as [number, number, number], yaw: 0 } };
  return new HideoutWorld({ ...header, palette: [blockOf("air")], furniture, signs }, new Uint16Array(16 * 16 * 8));
}

test("indoors is under a roof, not under a tree or a lintel", () => {
  const grid = new TestGrid();
  assert.equal(isIndoors(grid, 4.5, 1, 4.5, false), false);
  for (let x = 3; x < 6; x++) for (let z = 3; z < 6; z++) grid.put(x, 5, z, "oak_leaves[distance=1]");
  assert.equal(isIndoors(grid, 4.5, 1, 4.5, false), false);
  for (let x = 3; x < 6; x++) for (let z = 3; z < 9; z++) grid.put(x, 5, z, "oak_planks");
  assert.equal(isIndoors(grid, 4.5, 1, 4.5, false), true);
  assert.equal(isIndoors(new TestGrid().put(4, 3, 4, "stone"), 4.5, 1, 4.5, false), false);
});

test("indoors does not flicker in the doorway", () => {
  const grid = new TestGrid();
  for (let x = 0; x < 16; x++) for (let z = 0; z < 5; z++) grid.put(x, 4, z, "stone");
  assert.equal(isIndoors(grid, 4.5, 1, 4.5, false), false);
  assert.equal(isIndoors(grid, 4.5, 1, 4.5, true), true);
});

test("a house in front of the player is in the view, a tree or a low fence is not", () => {
  const grid = new TestGrid();
  assert.equal(heightInView(grid, 8.5, 1, 4.5), null);
  for (let x = 6; x < 12; x++) for (let y = 1; y < 6; y++) grid.put(x, y, 7, "oak_planks");
  assert.equal(heightInView(grid, 8.5, 1, 4.5), 3.4);
  assert.equal(heightInView(grid, 8.5, 1, 8.5), null);
  const paper = new TestGrid();
  const shoji = { state: "nrc_hideout:shoji_wall", collides: true, full: true, fluid: false, light: 0 };
  paper.get = (_x, y, z) => (y > 0 && y < 6 && z === 7 ? shoji : { ...shoji, collides: false, full: false });
  assert.equal(heightInView(paper, 8.5, 1, 4.5), 3.4);
  const wood = new TestGrid();
  for (let x = 6; x < 12; x++) for (let y = 1; y < 6; y++) wood.put(x, y, 7, "oak_leaves[distance=1]");
  assert.equal(heightInView(wood, 8.5, 1, 4.5), null);
});

test("others move smoothly between two reports", () => {
  const track = new Track({ x: 0, y: 1, z: 0, yaw: 170 }, 1000);
  track.push({ x: 1, y: 1, z: 0, yaw: -170 }, 1100);
  const spot = { x: 0, y: 0, z: 0, yaw: 0 };
  assert.equal(track.read(1170, spot), true);
  assert.equal(spot.x, 0.5);
  assert.equal(spot.yaw, 180);
  assert.equal(track.read(1300, spot), false);
  assert.equal(spot.x, 1);
});

test("others start softly after a pause and jump when they are teleported", () => {
  const track = new Track({ x: 0, y: 1, z: 0, yaw: 0 }, 0);
  track.push({ x: 0.2, y: 1, z: 0, yaw: 0 }, 5000);
  const spot = { x: 0, y: 0, z: 0, yaw: 0 };
  track.read(5010, spot);
  assert.equal(spot.x, 0);
  track.push({ x: 40, y: 1, z: 0, yaw: 0 }, 5050);
  track.read(5051, spot);
  assert.equal(spot.x, 40);
});

test("seats turn with their furniture", () => {
  const seats = (turn: number) => seatsOf({ key: 1, kind: "sofa", at: [5, 1, 5], turn }, SOFA).map(([x, , z]) => [x, z]);
  assert.deepEqual(seats(0), [[5.5, 5.5], [4.5, 5.5]]);
  assert.deepEqual(seats(1), [[5.5, 5.5], [5.5, 4.5]]);
  assert.deepEqual(seats(2), [[5.5, 5.5], [6.5, 5.5]]);
});

test("the nearest thing in front can be used", () => {
  const room = world([{ key: 1, kind: "sofa", at: [5, 1, 5], turn: 2 }, { key: 2, kind: "radio", at: [3, 1, 5], turn: 0 }]);
  const looking = (yaw: number) => findUsable(room, KINDS, { x: 4.5, y: 1, z: 5.5, yaw });
  assert.equal(looking(-90)?.kind, "seat");
  assert.equal(looking(90)?.kind, "radio");
  assert.equal(findUsable(room, KINDS, { x: 12, y: 1, z: 12, yaw: 0 }), null);
});

test("doors are touched, iron ones are not", () => {
  const room = world();
  room.set(4, 1, 4, blockOf("iron_door[half=lower]"));
  assert.equal(findUsable(room, KINDS, { x: 4.5, y: 1, z: 5.5, yaw: 180 }), null);
  room.set(4, 1, 4, blockOf("oak_door[half=lower]"));
  const door = findUsable(room, KINDS, { x: 4.5, y: 1, z: 5.5, yaw: 180 });
  assert.deepEqual(door?.kind === "door" && door.cell, [4, 1, 4]);
});

test("a sign is read page by page, empty sides are left out", () => {
  const sign: Sign = { at: [1, 1, 1], front: ["Welcome", " home ", "", ""], back: ["", "", "", ""] };
  assert.deepEqual(signPages(sign), ["Welcome\nhome"]);
  assert.equal(findUsable(world([], [sign]), KINDS, { x: 1.5, y: 1, z: 2.5, yaw: 180 })?.kind, "sign");
  assert.equal(findUsable(world([], [{ ...sign, front: sign.back }]), KINDS, { x: 1.5, y: 1, z: 2.5, yaw: 180 }), null);
});

test("tries again slower and slower, gives up, and starts over after a steady time", () => {
  const retry = new Retry();
  const waits = Array.from({ length: 7 }, () => retry.lost(0));
  assert.deepEqual(waits, [1000, 2000, 4000, 8000, 15000, 15000, null]);
  retry.connected(0);
  assert.equal(retry.lost(500), null);
  retry.reset();
  retry.connected(0);
  assert.equal(retry.lost(20000), 1000);
});
