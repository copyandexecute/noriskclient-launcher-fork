import type { BlockState } from "../protocol";

export type Box = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
export type Side = "north" | "east" | "south" | "west";

export interface NamedState {
  name: string;
  props: Record<string, string>;
}

const SIDES: readonly Side[] = ["north", "east", "south", "west"];
const FENCE_HEIGHT = 1.5;
const DOOR_WIDTH = 3 / 16;
const NONE: readonly Box[] = [];
const FULL: readonly Box[] = [[0, 0, 0, 1, 1, 1]];

const HEIGHTS: readonly [RegExp, number][] = [
  [/_carpet$/, 1 / 16],
  [/^(dirt_path|farmland)$/, 15 / 16],
  [/^(soul_sand|mud)$/, 14 / 16],
  [/_bed$/, 9 / 16],
  [/^(enchanting_table)$/, 12 / 16],
  [/^stonecutter$/, 9 / 16],
  [/^daylight_detector$/, 6 / 16],
  [/campfire$/, 7 / 16],
  [/^(sculk_sensor|calibrated_sculk_sensor|sculk_shrieker)$/, 8 / 16],
  [/^(repeater|comparator)$/, 2 / 16],
  [/^lily_pad$/, 1 / 16],
];

const THIN: readonly [RegExp, number, number][] = [
  [/(^|_)candle$/, 6 / 16, 6 / 16],
  [/^flower_pot$|^potted_/, 5 / 16, 6 / 16],
  [/(_head|_skull)$/, 4 / 16, 8 / 16],
  [/(^|_)lantern$/, 5 / 16, 9 / 16],
  [/(^|_)(chain|rod)$/, 6 / 16, 1],
  [/(^|_)chest$/, 1 / 16, 14 / 16],
  [/^cake$|_cake$/, 1 / 16, 8 / 16],
  [/^cactus$/, 1 / 16, 15 / 16],
  [/^(brewing_stand)$/, 7 / 16, 14 / 16],
  [/^bamboo$/, 6 / 16, 1],
  [/^(turtle_egg|sea_pickle)$/, 3 / 16, 7 / 16],
  [/(^|_)golem_statue$/, 3 / 16, 14 / 16],
  [/^(lectern|bell|grindstone)$/, 2 / 16, 1],
  [/^decorated_pot$/, 1 / 16, 1],
  [/^conduit$/, 5 / 16, 11 / 16],
];

const CLIMBABLE = /^(ladder|vine|scaffolding|cave_vines|twisting_vines|weeping_vines)(_plant)?$/;
const LEAVES = /_leaves$|^(azalea|flowering_azalea)$/;

export const opposite = (side: Side): Side => SIDES[(SIDES.indexOf(side) + 2) % 4];
export const clockwise = (side: Side): Side => SIDES[(SIDES.indexOf(side) + 1) % 4];

export function parseState(state: string): NamedState {
  const bracket = state.indexOf("[");
  if (bracket < 0) return { name: state, props: {} };
  const pairs = state.slice(bracket + 1, -1).split(",").map((pair) => pair.split("="));
  return { name: state.slice(0, bracket), props: Object.fromEntries(pairs) };
}

function sideBox(side: Side, thickness: number, y0 = 0, y1 = 1): Box {
  switch (side) {
    case "north":
      return [0, y0, 0, 1, y1, thickness];
    case "south":
      return [0, y0, 1 - thickness, 1, y1, 1];
    case "west":
      return [0, y0, 0, thickness, y1, 1];
    case "east":
      return [1 - thickness, y0, 0, 1, y1, 1];
  }
}

function centered(inset: number, height: number): Box {
  return [inset, 0, inset, 1 - inset, height, 1 - inset];
}

function armBox(side: Side, half: number, height: number): Box {
  const [low, high] = [0.5 - half, 0.5 + half];
  switch (side) {
    case "north":
      return [low, 0, 0, high, height, low];
    case "south":
      return [low, 0, high, high, height, 1];
    case "west":
      return [0, 0, low, low, height, high];
    case "east":
      return [high, 0, low, 1, height, high];
  }
}

function connected(props: Record<string, string>, half: number, height: number): Box[] {
  const arms = SIDES.filter((side) => props[side] && props[side] !== "false" && props[side] !== "none");
  return [centered(0.5 - half, height), ...arms.map((side) => armBox(side, half, height))];
}

function intersect(a: Box, b: Box): Box {
  return [
    Math.max(a[0], b[0]),
    Math.max(a[1], b[1]),
    Math.max(a[2], b[2]),
    Math.min(a[3], b[3]),
    Math.min(a[4], b[4]),
    Math.min(a[5], b[5]),
  ];
}

function stairs({ facing, half, shape = "straight" }: Record<string, string>): Box[] {
  const back = (facing ?? "north") as Side;
  const upsideDown = half === "top";
  const base: Box = upsideDown ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1];
  const [y0, y1] = upsideDown ? [0, 0.5] : [0.5, 1];
  const wall = sideBox(back, 0.5, y0, y1);
  if (shape === "straight") return [base, wall];
  const side = shape.endsWith("left") ? opposite(clockwise(back)) : clockwise(back);
  const sideWall = sideBox(side, 0.5, y0, y1);
  if (shape.startsWith("outer")) return [base, intersect(wall, sideWall)];
  return [base, wall, intersect(sideBox(opposite(back), 0.5, y0, y1), sideWall)];
}

function door({ facing, open, hinge }: Record<string, string>): Box[] {
  const ahead = (facing ?? "north") as Side;
  if (open !== "true") return [sideBox(opposite(ahead), DOOR_WIDTH)];
  return [sideBox(hinge === "right" ? clockwise(ahead) : opposite(clockwise(ahead)), DOOR_WIDTH)];
}

function trapdoor({ facing, half, open }: Record<string, string>): Box[] {
  if (open === "true") return [sideBox(opposite((facing ?? "north") as Side), DOOR_WIDTH)];
  return half === "top" ? [[0, 1 - DOOR_WIDTH, 0, 1, 1, 1]] : [[0, 0, 0, 1, DOOR_WIDTH, 1]];
}

function fenceGate({ facing, open }: Record<string, string>): readonly Box[] {
  if (open === "true") return NONE;
  const alongX = facing === "north" || facing === "south";
  return [alongX ? [0, 0, 0.375, 1, FENCE_HEIGHT, 0.625] : [0.375, 0, 0, 0.625, FENCE_HEIGHT, 1]];
}

function slab({ type }: Record<string, string>): readonly Box[] {
  if (type === "double") return FULL;
  return type === "top" ? [[0, 0.5, 0, 1, 1, 1]] : [[0, 0, 0, 1, 0.5, 1]];
}

function snow({ layers }: Record<string, string>): readonly Box[] {
  const height = (Number(layers ?? 1) - 1) / 8;
  return height > 0 ? [[0, 0, 0, 1, height, 1]] : NONE;
}

function boxesOf(block: BlockState): readonly Box[] {
  if (!block.collides) return NONE;
  const { name, props } = parseState(block.state);
  if (name === "barrier") return [[0, 0, 0, 1, FENCE_HEIGHT, 1]];
  if (block.full) return FULL;
  if (CLIMBABLE.test(name)) return NONE;
  if (name.endsWith("_slab")) return slab(props);
  if (name.endsWith("_stairs")) return stairs(props);
  if (name.endsWith("_fence_gate")) return fenceGate(props);
  if (name.endsWith("_fence")) return connected(props, 0.125, FENCE_HEIGHT);
  if (name.endsWith("_wall")) return connected(props, 0.25, FENCE_HEIGHT);
  if (name.endsWith("_pane") || name.endsWith("_bars")) return connected(props, 0.0625, 1);
  if (name.endsWith("_trapdoor")) return trapdoor(props);
  if (name.endsWith("_door")) return door(props);
  if (name === "snow") return snow(props);
  const height = HEIGHTS.find(([pattern]) => pattern.test(name));
  if (height) return [[0, 0, 0, 1, height[1], 1]];
  const thin = THIN.find(([pattern]) => pattern.test(name));
  return thin ? [centered(thin[1], thin[2])] : FULL;
}

const shapes = new WeakMap<BlockState, readonly Box[]>();
const climbables = new WeakMap<BlockState, boolean>();
const leaves = new WeakMap<BlockState, boolean>();
const dividers = new WeakMap<BlockState, boolean>();
const solids = new WeakMap<BlockState, boolean>();

function remembered<T>(cache: WeakMap<BlockState, T>, block: BlockState, find: (block: BlockState) => T): T {
  const known = cache.get(block);
  if (known !== undefined) return known;
  const found = find(block);
  cache.set(block, found);
  return found;
}

export const collisionBoxes = (block: BlockState) => remembered(shapes, block, boxesOf);

export const isClimbable = (block: BlockState) =>
  remembered(climbables, block, ({ state }) => CLIMBABLE.test(parseState(state).name));

export const isLeaf = (block: BlockState) => remembered(leaves, block, ({ state }) => LEAVES.test(parseState(state).name));

export const isDivider = (block: BlockState) =>
  remembered(dividers, block, ({ state, full }) => !full && /(_pane|_bars|_door)$/.test(parseState(state).name));

export const isSolid = (block: BlockState) =>
  remembered(solids, block, ({ state, collides, full }) => {
    const { name } = parseState(state);
    if (!collides || name === "barrier" || LEAVES.test(name)) return false;
    return full || !/(_fence|_wall|_pane|_bars|_door|chain|lantern)$/.test(name);
  });
