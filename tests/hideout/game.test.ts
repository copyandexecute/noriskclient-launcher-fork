import assert from "node:assert/strict";
import { test } from "node:test";
import { Retry } from "../../src/features/hideout/game/retry.ts";
import { isBuried, isHidden, openAround, openRooms, roomInFront, roomsBelow, sightFrom, skylineOf, UNCUT } from "../../src/features/hideout/game/opening.ts";
import { enteredRoom, roomAt } from "../../src/features/hideout/game/room.ts";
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

const NORTH_WEST_HOUSE = { low: 3, high: 9, roof: 5 };

function houseGrid(): TestGrid {
  const { low, high, roof } = NORTH_WEST_HOUSE;
  const grid = new TestGrid();
  for (let x = low; x <= high; x++) {
    for (let z = low; z <= high; z++) {
      grid.put(x, roof, z, "oak_planks");
      const isWall = x === low || x === high || z === low || z === high;
      for (let y = 1; isWall && y < roof; y++) grid.put(x, y, z, "bricks");
    }
  }
  grid.put(low, 1, 6, "air").put(low, 2, 6, "air");
  return grid;
}

const SIGHT = sightFrom(45);

function opened(grid: TestGrid, x: number, y: number, z: number): (x: number, z: number) => number {
  const tops = new Float32Array(grid.size * grid.size).fill(UNCUT);
  openRooms(grid, skylineOf(grid), [roomAt(grid, { x, y, z })!], SIGHT, tops);
  return (cx, cz) => tops[cz * grid.size + cx];
}

test("a room ends at its walls and its door", () => {
  const grid = houseGrid();
  const room = roomAt(grid, { x: 6, y: 1, z: 6 })!;
  assert.deepEqual([room.cells.size, room.floor, room.ceiling], [25, 1, 5]);
  assert.equal(roomAt(grid, { x: 1, y: 1, z: 6 }), null);
  assert.ok(enteredRoom(grid, { x: 3, y: 1, z: 6 }));
});

test("standing under a tree or a small roof is not a room", () => {
  const grid = new TestGrid();
  for (let x = 3; x < 6; x++) for (let z = 3; z < 6; z++) grid.put(x, 5, z, "oak_leaves[distance=1]").put(x + 6, 5, z, "oak_planks");
  assert.equal(enteredRoom(grid, { x: 4, y: 1, z: 4 }), null);
  assert.equal(enteredRoom(grid, { x: 10, y: 1, z: 4 }), null);
});

test("walls toward the camera drop, the far ones stay, the ceiling is gone", () => {
  const top = opened(houseGrid(), 6, 1, 6);
  assert.deepEqual([top(9, 6), top(6, 9), top(9, 9), top(3, 9), top(9, 3)], [2, 2, 2, 2, 2]);
  assert.deepEqual([top(3, 5), top(5, 3), top(3, 3), top(3, 6)], [5, 5, 5, 5]);
  assert.equal(top(6, 6), 5);
  assert.equal(top(1, 1), UNCUT);
});

test("a wall between two open rooms drops as well", () => {
  const grid = houseGrid();
  for (let z = 4; z < 9; z++) for (let y = 1; y < 5; y++) if (z !== 6 || y > 2) grid.put(6, y, z, "bricks");
  const top = opened(grid, 5, 1, 6);
  assert.equal(roomAt(grid, { x: 5, y: 1, z: 6 })!.cells.size, 21);
  assert.deepEqual([top(6, 5), top(6, 7)], [2, 2]);
  assert.equal(top(3, 5), 5);
});

function tower(): TestGrid {
  const grid = new TestGrid();
  for (const base of [0, 5]) {
    for (let x = 2; x <= 10; x++) {
      for (let z = 2; z <= 10; z++) {
        if (base) grid.put(x, base, z, "oak_planks");
        const isWall = x === 2 || x === 10 || z === 2 || z === 10;
        for (let y = base + 1; y < base + 5; y++) if (isWall) grid.put(x, y, z, "bricks");
        if (base) grid.put(x, 10, z, "oak_planks");
      }
    }
  }
  for (let step = 0; step < 5; step++) {
    grid.put(3 + step, 5, 3, "air");
    for (let y = 1; y <= step; y++) grid.put(3 + step, y, 3, "stone");
  }
  return grid;
}

test("every storey is a room of its own although stairs lead up", () => {
  const grid = tower();
  const floors = (level: number) => roomsBelow(grid, skylineOf(grid), level, 1).map(({ floor }) => floor);
  assert.deepEqual(floors(5), [1]);
  assert.deepEqual(floors(10), [6]);
  const ground = roomAt(grid, { x: 8, y: 1, z: 8 })!;
  assert.equal(ground.floor, 1);
  assert.equal(isBuried(grid, ground), false);
});

test("the lintel of the far door hides who stands under it", () => {
  const grid = houseGrid();
  const tops = new Float32Array(grid.size * grid.size).fill(UNCUT);
  openRooms(grid, skylineOf(grid), [roomAt(grid, { x: 6, y: 1, z: 6 })!], SIGHT, tops);
  assert.equal(isHidden(grid, { x: 6.5, y: 1, z: 6.5 }, SIGHT, tops), false);
  assert.equal(isHidden(grid, { x: 2.9, y: 1, z: 6.5 }, SIGHT, tops), true);
  openAround(grid, { x: 2.9, y: 1, z: 6.5 }, SIGHT, tops);
  assert.equal(isHidden(grid, { x: 2.9, y: 1, z: 6.5 }, SIGHT, tops), false);
});

test("a house hides who stands behind it, not who stands in front", () => {
  const grid = houseGrid();
  assert.equal(isHidden(grid, { x: 2.5, y: 1, z: 2.5 }, SIGHT), true);
  assert.equal(isHidden(grid, { x: 10.5, y: 1, z: 10.5 }, SIGHT), false);
  assert.ok(roomInFront(grid, skylineOf(grid), { x: 2.5, y: 1, z: 2.5 }, SIGHT));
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
