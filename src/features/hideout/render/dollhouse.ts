import type { Vec3 } from "../protocol.ts";
import type { HideoutWorld } from "../world.ts";
import type { Island } from "./meshing/island.ts";

export interface Dollhouse {
  island: Island;
  cut: number;
  lowest: number;
  highest: number;
}

const GROWN = /^(air|bedrock|stone|dirt|grass_block|sand|sandstone|water|gravel|andesite|short_grass|tall_grass|dandelion|poppy|cornflower|oxeye_daisy|vine|light|barrier|.*_leaves|(oak|birch)_log)(\[|$)/;
const TREE = /_(leaves|log)(\[|$)/;
const [SMALLEST, LARGEST] = [15, 30];
const LANDSCAPE = 27;
const REACH = 24;
const ENOUGH_INDOORS = 9;
const HIGHEST_CEILING = 12;
const STOREY = 4;
const LOWEST_WALLS = 2;
const CHEST = 0.9;

interface Extent {
  from: Vec3;
  to: Vec3;
}

function builtExtent(world: HideoutWorld): Extent | null {
  const built = world.palette.map(({ state }) => !GROWN.test(state));
  const [sx, , sz] = world.spawn.at.map(Math.floor);
  const extent: Extent = { from: [Infinity, Infinity, Infinity], to: [-Infinity, -Infinity, -Infinity] };
  let count = 0;
  for (let z = Math.max(0, sz - REACH); z <= Math.min(world.size - 1, sz + REACH); z++) {
    for (let x = Math.max(0, sx - REACH); x <= Math.min(world.size - 1, sx + REACH); x++) {
      for (let y = 1; y < world.height; y++) {
        if (!built[world.cells[world.index(x, y, z)]]) continue;
        count++;
        [x, y, z].forEach((part, axis) => {
          extent.from[axis] = Math.min(extent.from[axis], part);
          extent.to[axis] = Math.max(extent.to[axis], part + 1);
        });
      }
    }
  }
  return count > 24 ? extent : null;
}

const isCeiling = ({ state, full }: { state: string; full: boolean }): boolean => full && !TREE.test(state);

function ceilingAbove(world: HideoutWorld, [x, y, z]: Vec3, reach = HIGHEST_CEILING): number | null {
  const [cx, floor, cz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  for (let height = floor + 1; height <= Math.min(world.height - 1, floor + reach); height++) {
    if (isCeiling(world.get(cx, height, cz))) return height;
  }
  return null;
}

export function wallsInView(world: HideoutWorld, at: Vec3): number | null {
  const [x, y, z] = at;
  if (ceilingAbove(world, at) !== null) return Math.floor(y) + LOWEST_WALLS;
  for (let up = CHEST; up < REACH; up += 0.5) {
    const blocked = isCeiling(world.get(Math.floor(x), Math.floor(y + up), Math.floor(z + up - CHEST)));
    if (blocked) return Math.floor(y) + Math.max(LOWEST_WALLS, Math.floor(up));
  }
  return null;
}

function ceilingsAround(world: HideoutWorld, island: Island): number[] {
  const ceilings: number[] = [];
  const reach = Math.ceil(island.radius);
  for (let z = Math.floor(island.z) - reach; z <= island.z + reach; z++) {
    for (let x = Math.floor(island.x) - reach; x <= island.x + reach; x++) {
      if (world.get(x, island.floor, z).full) continue;
      const ceiling = ceilingAbove(world, [x, island.floor, z]);
      if (ceiling !== null) ceilings.push(ceiling);
    }
  }
  return ceilings.sort((a, b) => a - b);
}

function highestBlock(world: HideoutWorld, island: Island): number {
  const reach = Math.ceil(island.radius);
  for (let y = world.height - 1; y > island.floor; y--) {
    for (let z = Math.floor(island.z) - reach; z <= island.z + reach; z++) {
      for (let x = Math.floor(island.x) - reach; x <= island.x + reach; x++) if (world.get(x, y, z).collides) return y + 1;
    }
  }
  return island.floor + STOREY;
}

function islandOf(world: HideoutWorld): Island {
  const floor = Math.floor(world.spawn.at[1]);
  const extent = builtExtent(world);
  if (!extent) {
    const radius = ceilingAbove(world, world.spawn.at) === null ? LANDSCAPE : SMALLEST + 2;
    return { x: world.spawn.at[0], z: world.spawn.at[2], radius, floor };
  }
  const [x, z] = [(extent.from[0] + extent.to[0]) / 2, (extent.from[2] + extent.to[2]) / 2];
  const half = Math.hypot(extent.to[0] - extent.from[0], extent.to[2] - extent.from[2]) / 2;
  return { x, z, radius: Math.max(SMALLEST, Math.min(LARGEST, half + 3)), floor };
}

export function dollhouseOf(world: HideoutWorld): Dollhouse {
  const island = islandOf(world);
  const ceilings = ceilingsAround(world, island);
  const highest = highestBlock(world, island);
  const cut = ceilings.length >= ENOUGH_INDOORS ? ceilings[Math.floor(ceilings.length * 0.3)] : highest;
  return { island, cut, lowest: island.floor + 1, highest: Math.max(highest, cut) };
}
