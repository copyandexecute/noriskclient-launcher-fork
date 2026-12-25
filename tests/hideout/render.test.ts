import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";
import type { BlockState } from "../../src/features/hideout/protocol.ts";
import { type BlockModel, blockModel } from "../../src/features/hideout/render/blocks/block-model.ts";
import { wallBehind, wallTouched } from "../../src/features/hideout/render/blocks/mount.ts";
import { daylightAt } from "../../src/features/hideout/render/daylight.ts";
import { openingAt, sightFrom, skylineOf } from "../../src/features/hideout/game/opening.ts";
import { dollhouseOf } from "../../src/features/hideout/browser/dollhouse.ts";
import type { CompiledModel, Grid } from "../../src/features/hideout/render/meshing/compiled.ts";
import { computeLight } from "../../src/features/hideout/render/meshing/light.ts";
import { MeshedWorld } from "../../src/features/hideout/render/meshing/meshed-world.ts";
import { paintTexture } from "../../src/features/hideout/render/textures/recipes.ts";
import { readZip } from "../../src/features/hideout/render/zip.ts";
import { HideoutWorld } from "../../src/features/hideout/world.ts";

const block = (state: string, over: Partial<BlockState> = {}): BlockState => ({ state, collides: true, full: false, fluid: false, light: 0, ...over });
const AIR = block("air", { collides: false });
const STONE = block("stone", { full: true });

const EVERYDAY = [
  "oak_stairs[facing=east,half=top,shape=inner_left,waterlogged=true]",
  "stone_slab[type=bottom,waterlogged=false]",
  "oak_fence[east=true,north=false,south=true,west=false]",
  "cobblestone_wall[up=true,north=tall,east=low]",
  "oak_door[facing=west,half=upper,hinge=left,open=true]",
  "spruce_trapdoor[facing=north,half=top,open=true]",
  "chest[facing=south,type=left]",
  "white_bed[facing=north,part=head]",
  "red_bed[facing=south,part=foot]",
  "lantern[hanging=true]",
  "ladder[facing=north]",
  "glass_pane[east=true]",
  "enchanting_table",
  "brewing_stand",
  "campfire[lit=true]",
  "cauldron",
  "anvil[facing=west]",
  "flower_pot",
  "a_block_from_next_year",
];
const GROWN = ["short_grass", "poppy", "potted_cactus", "wheat[age=7]", "torch", "wall_torch[facing=east]", "red_carpet", "rail[shape=north_south]", "a_plant_from_next_year"];

test("every block gets a shape and painted textures, also an unknown one", () => {
  for (const state of [...EVERYDAY.map((name) => block(name)), ...GROWN.map((name) => block(name, { collides: false }))]) {
    const { quads } = blockModel(state);
    assert.ok(quads.length > 0, state.state);
    for (const { corners, texture } of quads) {
      assert.ok(corners.flat().every(Number.isFinite), state.state);
      assert.ok(paintTexture(texture).pixels.some((part) => part > 0), `${state.state} ${texture}`);
    }
  }
});

test("furniture filler and light blocks stay invisible", () => {
  for (const name of ["air", "cave_air", "barrier", "light[level=15]"]) assert.equal(blockModel(block(name)).quads.length, 0, name);
});

const compiled = ({ quads, occludes, dims, natural }: BlockModel, light = 0): CompiledModel => ({
  quads: quads.map(({ corners, uv, normal, side }) => ({ corners: corners.flat(), uv: uv.flat(), normal, layer: 0, side, glow: 0, translucent: false, group: -1 })),
  raised: null,
  occludes,
  dims,
  natural,
  fills: [],
  light,
  wall: 0,
  halo: null,
});

const LAMP = 2;
function gridOf(size: number, height: number, filled: (x: number, y: number, z: number) => number): Grid {
  const models = [compiled(blockModel(AIR)), compiled(blockModel(STONE)), compiled(blockModel(block("glowstone", { full: true })), 15)];
  const cells = new Uint16Array(size * size * height);
  for (let y = 0; y < height; y++) for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) cells[(y * size + z) * size + x] = filled(x, y, z);
  return { size, height, cells, models };
}

const facesOf = (grid: Grid): number => {
  const meshed = new MeshedWorld(grid, null, []);
  return meshed.sections([0, 0]).reduce((sum, section) => sum + (meshed.mesh(section).solid?.indices.length ?? 0) / 6, 0);
};

test("faces between solid blocks are left out", () => {
  const underside = 1;
  assert.equal(facesOf(gridOf(5, 5, (x, y, z) => (x === 2 && y === 2 && z === 2 ? 1 : 0))), 6 + underside);
  const cube = (at: number) => at >= 1 && at <= 3;
  assert.equal(facesOf(gridOf(5, 5, (x, y, z) => (cube(x) && cube(y) && cube(z) ? 1 : 0))), 9 * 6 + underside);
});

test("lamps light the cells around them and walls stop daylight", () => {
  const inside = (at: number) => at > 0 && at < 6;
  const grid = gridOf(7, 7, (x, y, z) => (x === 3 && y === 3 && z === 3 ? LAMP : inside(x) && inside(y) && inside(z) ? 0 : 1));
  const { sky, block: lamp } = computeLight(grid);
  const cell = (x: number, y: number, z: number) => (y * 7 + z) * 7 + x;
  assert.equal(lamp[cell(4, 3, 3)], 14);
  assert.equal(lamp[cell(5, 3, 3)], 13);
  assert.equal(sky[cell(5, 5, 5)], 0);
});

test("a changed block touches only the columns around it", () => {
  const meshed = new MeshedWorld(gridOf(48, 4, (_x, y) => (y === 0 ? 1 : 0)), null, []);
  assert.deepEqual(meshed.change([], [[(1 * 48 + 24) * 48 + 24, 1]]), ["1,1"]);
});

function worldOf(filled: (x: number, y: number, z: number) => number): HideoutWorld {
  const [size, height] = [48, 24];
  const { cells } = gridOf(size, height, filled);
  const palette = [AIR, STONE, block("stone_bricks", { full: true })];
  return new HideoutWorld(
    { id: "a", name: "A", theme: "meadow", version: 1, size, height, time: 0, spawn: { at: [24.5, 4, 14.5], yaw: 0 }, palette, furniture: [], signs: [] },
    cells,
  );
}

const between = (at: number, low: number, high: number) => at >= low && at <= high;
const house = worldOf((x, y, z) => {
  if (y < 4) return 1;
  if (!between(x, 20, 30) || !between(z, 18, 28)) return 0;
  const wall = x === 20 || x === 30 || z === 18 || z === 28;
  return y === 8 || (y < 8 && wall) ? 2 : 0;
});

test("a dollhouse is centered on the building and cut below its roof", () => {
  const { island, cut, lowest, highest } = dollhouseOf(house);
  assert.deepEqual([island.x, island.z, island.floor], [25.5, 23.5, 4]);
  assert.equal(cut, 8);
  assert.ok(lowest < cut && highest === 9);
});

test("things on a wall know their wall", () => {
  assert.equal(wallBehind({ name: "oak_wall_sign", props: { facing: "south" } }), 2);
  assert.equal(wallBehind({ name: "lever", props: { face: "wall", facing: "east" } }), 4);
  assert.equal(wallBehind({ name: "lever", props: { face: "floor", facing: "east" } }), 0);
  assert.equal(wallBehind({ name: "vine", props: { north: "false", east: "true" } }), 5);
  assert.equal(wallBehind({ name: "torch", props: {} }), 0);
  assert.equal(wallTouched([[0.1, 0.1, 0.9], [0.9, 0.9, 1]]), 3);
  assert.equal(wallTouched([[0, 0, 0], [1, 0.05, 1]]), 0);
  assert.equal(wallTouched([[0.4, 0.1, 0.4], [0.6, 0.9, 0.6]]), 0);
});

test("the game opens what hides the player", () => {
  const opening = (x: number, z: number) => openingAt(house, skylineOf(house), { x, y: 4, z }, sightFrom(45));
  assert.equal(opening(25.5, 23.5).room?.ceiling, 8);
  assert.equal(opening(19.5, 17.5).front?.ceiling, 8);
  assert.deepEqual(opening(25.5, 40.5), { room: null, hidden: false, front: null });
});

test("days are bright, nights are dark and time wraps around", () => {
  assert.equal(daylightAt(6000).darkness, 0);
  assert.ok(daylightAt(18000).darkness > 0.9);
  assert.deepEqual(daylightAt(30000), daylightAt(6000));
});

function zipOf(name: string, content: string): ArrayBuffer {
  const [path, plain] = [Buffer.from(name), Buffer.from(content)];
  const packed = deflateRawSync(plain);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(path.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(8, 10);
  entry.writeUInt32LE(packed.length, 20);
  entry.writeUInt32LE(plain.length, 24);
  entry.writeUInt16LE(path.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + path.length + packed.length, 16);
  const bytes = Buffer.concat([local, path, packed, entry, path, end]);
  return new Uint8Array(bytes).buffer;
}

test("the resource pack can be unpacked", async () => {
  const files = await readZip(zipOf("assets/sofa.json", '{"a":1}'));
  assert.equal(new TextDecoder().decode(files.get("assets/sofa.json")), '{"a":1}');
  await assert.rejects(readZip(new ArrayBuffer(30)));
});
