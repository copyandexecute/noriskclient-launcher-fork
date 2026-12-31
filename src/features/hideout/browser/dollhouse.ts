import { isBuried, roomsBelow, skylineOf } from "../game/opening.ts";
import type { Room } from "../game/room.ts";
import type { Vec3 } from "../protocol.ts";
import type { Island } from "../render/meshing/island.ts";
import type { HideoutWorld } from "../world.ts";

export interface Dollhouse {
  island: Island;
  building: number | null;
  cut: number;
  lowest: number;
  highest: number;
}

const GROWN = /^(air|bedrock|stone|dirt|grass_block|sand|sandstone|water|gravel|andesite|short_grass|tall_grass|dandelion|poppy|cornflower|oxeye_daisy|vine|light|barrier|.*_leaves|(oak|birch)_log)(\[|$)/;
const [SMALLEST, LARGEST] = [9, 30];
const [CAVERN, GARDEN] = [17, 2.5];
const LANDSCAPE = 27;
const REACH = 24;
const STOREY = 4;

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

function roomsExtent(rooms: Room[], size: number): Extent {
  const columns = rooms.flatMap(({ cells }) => [...cells.keys()]);
  const [xs, zs] = [columns.map((cell) => cell % size), columns.map((cell) => Math.floor(cell / size))];
  return { from: [Math.min(...xs) - 1, 0, Math.min(...zs) - 1], to: [Math.max(...xs) + 2, 0, Math.max(...zs) + 2] };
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

function islandAround(from: Vec3, to: Vec3, floor: number): Pick<Dollhouse, "island" | "building"> {
  const [x, z] = [(from[0] + to[0]) / 2, (from[2] + to[2]) / 2];
  const building = Math.hypot(to[0] - from[0], to[2] - from[2]);
  return { island: { x, z, radius: Math.max(SMALLEST, Math.min(LARGEST, building / 2 + GARDEN)), floor }, building };
}

export function dollhouseOf(world: HideoutWorld): Dollhouse {
  const [x, y, z] = world.spawn.at;
  const floor = Math.floor(y);
  const rooms = roomsBelow(world, skylineOf(world), floor + STOREY, floor - 1);
  const isCave = rooms.some((room) => isBuried(world, room));
  const extent = isCave ? null : rooms.length ? roomsExtent(rooms, world.size) : builtExtent(world);
  const { island, building } = extent
    ? islandAround(extent.from, extent.to, floor)
    : { island: { x, z, radius: isCave ? CAVERN : LANDSCAPE, floor }, building: null };
  const highest = highestBlock(world, island);
  const cut = rooms.length ? Math.max(...rooms.map(({ ceiling }) => ceiling)) : highest;
  return { island, building, cut, lowest: floor + 1, highest: Math.max(highest, cut + 1) };
}
