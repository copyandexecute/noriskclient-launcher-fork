import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type Body,
  createBody,
  type Intent,
  RUN_SPEED,
  shownHeight,
  STEP_SECONDS,
  stepBody,
  WALK_SPEED,
  yawToward,
} from "../../src/features/hideout/game/movement.ts";
import { blockOf, TestGrid } from "./grid.ts";

const STAY: Intent = { x: 0, z: 0, run: false, sneak: false };
const EAST: Intent = { ...STAY, x: 1 };
const WEST: Intent = { ...STAY, x: -1 };
const SOUTH: Intent = { ...STAY, z: 1 };

function go(grid: TestGrid, body: Body, intent: Intent, seconds: number): Body {
  for (let t = 0; t < seconds; t += STEP_SECONDS) stepBody(grid, body, intent);
  return body;
}

const near = (actual: number, expected: number, slack = 0.01) =>
  assert.ok(Math.abs(actual - expected) <= slack, `${actual} is not ${expected}`);

test("walks and runs at its speed, then comes to rest", () => {
  const grid = new TestGrid();
  near(go(grid, createBody(2.5, 1, 8.5, 0), EAST, 1).x - 2.5, WALK_SPEED, 0.4);
  near(go(grid, createBody(2.5, 1, 8.5, 0), { ...EAST, run: true }, 1).x - 2.5, RUN_SPEED, 0.5);
  const body = go(grid, createBody(2.5, 1, 8.5, 0), EAST, 0.5);
  near(body.y, 1);
});

test("looks where it walks, like Minecraft counts yaw", () => {
  assert.equal(Math.abs(yawToward(0, 1)), 0);
  assert.equal(yawToward(-1, 0), 90);
  assert.equal(yawToward(1, 0), -90);
  assert.equal(Math.abs(yawToward(0, -1)), 180);
});

test("a wall stops, and walking into it at an angle slides along", () => {
  const grid = new TestGrid().wall(6);
  near(go(grid, createBody(4.5, 1, 4.5, 0), EAST, 1).x, 5.7);
  const slanted = go(grid, createBody(4.5, 1, 4.5, 0), { ...EAST, x: Math.SQRT1_2, z: Math.SQRT1_2 }, 1);
  near(slanted.x, 5.7);
  assert.ok(slanted.z > 6.5);
});

test("steps up one block with a hop, but not two", () => {
  const grid = new TestGrid().wall(6, "stone", 1);
  const body = createBody(4.5, 1, 4.5, 0);
  let hopped = false;
  let jumped = 0;
  for (let i = 0; i < 40; i++) {
    const before = shownHeight(body);
    stepBody(grid, body, EAST);
    hopped ||= body.hop > 0;
    jumped = Math.max(jumped, Math.abs(shownHeight(body) - before));
  }
  assert.ok(body.x > 6);
  near(body.y, 2);
  assert.ok(hopped);
  assert.ok(jumped < 0.35, `the picture jumps by ${jumped}`);
  near(go(new TestGrid().wall(6, "stone", 2), createBody(4.5, 1, 4.5, 0), EAST, 1).x, 5.7);
});

test("does not step up under a low ceiling", () => {
  const grid = new TestGrid().wall(6, "stone", 1).put(5, 3, 4, "stone").put(6, 3, 4, "stone");
  near(go(grid, createBody(4.5, 1, 4.5, 0), EAST, 1).x, 5.7);
});

test("slabs and stairs are walked up without a hop", () => {
  const grid = new TestGrid();
  grid.put(5, 1, 4, "oak_stairs[facing=east,half=bottom,shape=straight]").put(6, 1, 4, "stone");
  grid.put(7, 2, 4, "stone_slab[type=bottom]");
  const body = createBody(4.5, 1, 4.5, 0);
  let hopped = false;
  while (body.x < 7.5) {
    stepBody(grid, body, EAST);
    hopped ||= body.hop > 0;
  }
  near(body.y, 2.5);
  assert.ok(!hopped);
});

test("fences, closed gates and solid furniture are too high to climb", () => {
  for (const state of ["oak_fence[north=true,south=true]", "oak_fence_gate[facing=east,open=false]", "barrier", "stone_brick_wall[north=low,south=low]"]) {
    const body = go(new TestGrid().wall(6, state, 1), createBody(4.5, 1, 4.5, 0), EAST, 1);
    assert.ok(body.x < 6.2, state);
    near(body.y, 1);
  }
  const open = go(new TestGrid().wall(6, "oak_fence_gate[facing=east,open=true]", 1), createBody(4.5, 1, 4.5, 0), EAST, 1);
  assert.ok(open.x > 7);
});

test("doors hold when closed and let through when open, both halves", () => {
  const doorway = (open: boolean) => {
    const grid = new TestGrid().wall(6);
    for (const [y, half] of [[1, "lower"], [2, "upper"]] as const) {
      grid.put(6, y, 4, `oak_door[facing=east,half=${half},hinge=left,open=${open}]`);
    }
    return grid;
  };
  near(go(doorway(false), createBody(4.5, 1, 4.5, 0), EAST, 1).x, 5.7);
  assert.ok(go(doorway(true), createBody(4.5, 1, 4.5, 0), EAST, 1).x > 7);
});

test("finds the way into a doorway it hits with the shoulder", () => {
  const grid = new TestGrid().wall(6).put(6, 1, 4, "air").put(6, 2, 4, "air");
  assert.ok(go(grid, createBody(4.5, 1, 4.1, 0), EAST, 2).x > 7);
  assert.ok(go(grid, createBody(4.5, 1, 4.9, 0), EAST, 2).x > 7);
});

test("walks on carpets, thin snow and open trapdoors as it should", () => {
  const grid = new TestGrid().put(6, 1, 4, "red_carpet").put(8, 1, 4, "snow[layers=1]");
  const body = createBody(6.5, 1, 4.5, 0);
  go(grid, body, STAY, 0.2);
  near(body.y, 1 + 1 / 16);
  assert.ok(go(grid, body, EAST, 1).x > 9);
  const lid = new TestGrid("air").put(4, 0, 4, "oak_trapdoor[facing=north,half=top,open=false]");
  near(go(lid, createBody(4.5, 1.5, 4.5, 0), STAY, 1).y, 1);
});

test("falls off a ledge and lands", () => {
  const grid = new TestGrid();
  for (let y = 1; y <= 5; y++) grid.put(4, y, 4, "stone");
  const body = go(grid, createBody(4.5, 6, 4.5, 0), EAST, 1.5);
  near(body.y, 1);
  assert.ok(body.grounded);
});

test("water slows, carries, and lets out at the shore", () => {
  const grid = new TestGrid("water");
  for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) grid.put(x, 1, z, "water").put(x, 2, z, "water");
  for (let x = 10; x < 16; x++) grid.wall(x, "stone", 2);
  const body = go(grid, createBody(4.5, 1, 4.5, 0), STAY, 2);
  assert.ok(body.y > 1.9 && body.y < 2.6, `floats at ${body.y}`);
  const start = body.x;
  go(grid, body, EAST, 1);
  assert.ok(body.x - start < WALK_SPEED * 0.7);
  go(grid, body, EAST, 3);
  assert.ok(body.x > 10);
  near(body.y, 3);
});

test("ladders are climbed by pushing against the wall", () => {
  const grid = new TestGrid().wall(6, "stone", 5);
  for (let y = 1; y <= 5; y++) grid.put(5, y, 4, "ladder[facing=west]");
  for (let z = 0; z < 16; z++) for (let x = 7; x < 16; x++) grid.put(x, 5, z, "stone");
  const body = go(grid, createBody(4.5, 1, 4.5, 0), EAST, 3);
  near(body.y, 6);
  assert.ok(body.x > 6);
});

test("walks out of a block it stands in, whichever it is", () => {
  for (const state of ["stone", "barrier", "oak_fence", "oak_door[facing=east,half=lower,hinge=left,open=false]"]) {
    for (const intent of [EAST, WEST, SOUTH]) {
      const grid = new TestGrid().put(4, 1, 4, state).put(4, 2, 4, state).put(4, 3, 4, state);
      const body = go(grid, createBody(4.1, 1, 4.5, 0), intent, 1.5);
      assert.ok(Math.hypot(body.x - 4.1, body.z - 4.5) > 1, `stuck in ${state}`);
      near(body.y, 1);
    }
  }
});

test("a block that appears at the feet lifts instead of trapping", () => {
  const grid = new TestGrid();
  const body = createBody(4.5, 1, 4.5, 0);
  grid.put(4, 1, 4, "stone");
  near(go(grid, body, STAY, 0.2).y, 2);
});

test("cannot leave the base or walk through a wall from any place next to it", () => {
  const grid = new TestGrid();
  near(go(grid, createBody(1.5, 1, 4.5, 0), WEST, 2).x, 0.3);
  const walled = new TestGrid().wall(6);
  for (let x = 4; x < 5.7; x += 0.01) {
    assert.ok(go(walled, createBody(x, 1, 4.5, 0), { ...EAST, run: true }, 0.5).x < 5.71);
  }
});

test("random walks never end inside a block or in the air", () => {
  const states = ["stone", "oak_slab[type=bottom]", "oak_slab[type=top]", "oak_fence", "barrier", "oak_stairs[facing=north,half=bottom,shape=inner_left]", "red_carpet"];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 30; round++) {
    const grid = new TestGrid();
    for (let i = 0; i < 90; i++) {
      const [x, z] = [Math.floor(random() * 16), Math.floor(random() * 16)];
      if (x !== 8 || z !== 8) grid.put(x, 1 + Math.floor(random() * 2), z, states[Math.floor(random() * states.length)]);
    }
    const body = createBody(8.5, 1, 8.5, 0);
    for (let i = 0; i < 40; i++) {
      const angle = Math.floor(random() * 8) * (Math.PI / 4);
      go(grid, body, { x: Math.cos(angle), z: Math.sin(angle), run: random() > 0.5, sneak: false }, 0.4);
      const inside = grid.get(Math.floor(body.x), Math.floor(body.y + 0.6), Math.floor(body.z));
      assert.ok(!(inside.collides && inside.full), `inside ${inside.state}`);
    }
    go(grid, body, STAY, 2);
    assert.ok(body.grounded);
  }
});

test("test blocks look like the ones of the server", () => {
  assert.deepEqual(blockOf("oak_slab[type=bottom]"), { state: "oak_slab[type=bottom]", collides: true, full: false, fluid: false, light: 0 });
});
