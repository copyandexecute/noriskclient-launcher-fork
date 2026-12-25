import { isDivider, isSolid } from "./block-shape.ts";
import type { Grid } from "./movement.ts";

export interface Room {
  cells: Map<number, number>;
  floor: number;
  ceiling: number;
}

export interface Place {
  x: number;
  y: number;
  z: number;
}

const HIGHEST_CEILING = 24;
export const HEADROOM = 2;
const LONGEST_REACH = 26;
const STEPS = [1, 0, -1, -2, -3];
export const SIDES: readonly [x: number, z: number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const AROUND = [-1, 0, 1];
const [LOWEST_WALL, HIGHEST_WALL] = [3, 5];
const OPEN_SHARE = 0.5;
export const SAME_STOREY = 2;

export const blocksWay = (grid: Grid, x: number, y: number, z: number) => {
  const block = grid.get(x, y, z);
  return isSolid(block) || isDivider(block);
};

export function ceilingAbove(grid: Grid, x: number, y: number, z: number): number | null {
  for (let at = y; at < Math.min(grid.height, y + HIGHEST_CEILING); at++) if (isSolid(grid.get(x, at, z))) return at;
  return null;
}

export function isStandable(grid: Grid, x: number, y: number, z: number): boolean {
  return !blocksWay(grid, x, y, z) && !blocksWay(grid, x, y + 1, z);
}

export function floorNear(grid: Grid, x: number, y: number, z: number): number | null {
  for (const step of STEPS) {
    const at = y + step;
    if (isStandable(grid, x, at, z) && isSolid(grid.get(x, at - 1, z))) return at;
  }
  return isStandable(grid, x, y, z) ? y : null;
}

export function isInside(grid: Grid, x: number, y: number, z: number): boolean {
  return AROUND.every((dx) => AROUND.every((dz) => ceilingAbove(grid, x + dx, y + HEADROOM - 1, z + dz) !== null));
}

function median(values: number[]): number {
  return values.sort((a, b) => a - b)[values.length >> 1];
}

export function explore(grid: Grid, from: Place): { room: Room | null; cells: Map<number, number> } {
  const cells = new Map([[from.z * grid.size + from.x, from.y]]);
  const heights: number[] = [];
  let openEdges = 0;
  for (const [cell, floor] of cells) {
    const [x, z] = [cell % grid.size, Math.floor(cell / grid.size)];
    heights.push(ceilingAbove(grid, x, floor + HEADROOM, z)! - floor);
    let open = false;
    for (const [dx, dz] of SIDES) {
      const [nx, nz] = [x + dx, z + dz];
      if (nx < 0 || nz < 0 || nx >= grid.size || nz >= grid.size) continue;
      if (Math.hypot(nx - from.x, nz - from.z) > LONGEST_REACH || cells.has(nz * grid.size + nx)) continue;
      const next = floorNear(grid, nx, floor, nz);
      if (next === null || Math.abs(next - from.y) > SAME_STOREY) continue;
      if (isInside(grid, nx, next, nz)) cells.set(nz * grid.size + nx, next);
      else open = true;
    }
    if (open) openEdges++;
  }
  if (openEdges > cells.size * OPEN_SHARE) return { room: null, cells };
  const floor = median([...cells.values()]);
  return { room: { cells, floor, ceiling: floor + Math.min(HIGHEST_WALL, Math.max(LOWEST_WALL, median(heights))) }, cells };
}

export function roomAt(grid: Grid, { x, y, z }: Place): Room | null {
  const start = floorNear(grid, x, y, z);
  if (start === null || !isInside(grid, x, start, z)) return null;
  return explore(grid, { x, y: start, z }).room;
}

export function enteredRoom(grid: Grid, { x, y, z }: Place): Room | null {
  for (const [dx, dz] of [[0, 0], ...SIDES]) {
    if (!isStandable(grid, x + dx, y, z + dz) && !isStandable(grid, x + dx, y + 1, z + dz)) continue;
    const room = roomAt(grid, { x: x + dx, y, z: z + dz });
    if (room) return room;
  }
  return null;
}

export function isInRoom(room: Room, size: number, { x, y, z }: Place): boolean {
  const near = (cell: number) => Math.abs((room.cells.get(cell) ?? Infinity) - y) <= 3;
  return near(z * size + x) || SIDES.some(([dx, dz]) => near((z + dz) * size + x + dx));
}
