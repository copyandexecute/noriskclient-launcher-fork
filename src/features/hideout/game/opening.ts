import { isLeaf, isSolid } from "./block-shape.ts";
import { type Ground, risePerBlock, towardCamera } from "./look.ts";
import type { Grid } from "./movement.ts";
import { blocksWay, ceilingAbove, enteredRoom, floorNear, HEADROOM, isInside, type Place, type Room, SIDES } from "./room.ts";

export const UNCUT = 10000;

export interface Sight {
  toward: Ground;
  rise: number;
}

export const sightFrom = (yaw: number): Sight => ({ toward: towardCamera(yaw), rise: risePerBlock() });

const LOW_WALL = 1;
const MARCH = 0.5;
const WALL_DEPTH = 0.7;
const FARTHEST = 48;
const EDGE = 0.35;
const EDGES = [[-EDGE, -EDGE], [EDGE, -EDGE], [-EDGE, EDGE], [EDGE, EDGE]];
const WIDEST_DOOR = 3;
const EAVES = 2;
const [BURIED_DEPTH, BURIED_SHARE] = [3, 0.6];
const [CHEST, HEAD, TALLEST] = [0.9, 1.7, 2.3];
const AT_AND_AROUND = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]];
const WINDOW = [[0, 0], [1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1], [0.8, 0.8], [-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8]];

const covers = (grid: Grid, x: number, y: number, z: number) => {
  const block = grid.get(x, y, z);
  return isSolid(block) || isLeaf(block);
};

export function skylineOf(grid: Grid): Float32Array {
  const { size, height } = grid;
  const skyline = new Float32Array(size * size);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      let y = height;
      while (y > 0 && !covers(grid, x, y - 1, z)) y--;
      skyline[z * size + x] = y;
    }
  }
  return skyline;
}

function columnsAround(room: Room, size: number): Set<number> {
  const around = new Set<number>();
  for (const cell of room.cells.keys()) {
    const [x, z] = [cell % size, Math.floor(cell / size)];
    for (let nz = Math.max(0, z - 1); nz <= Math.min(size - 1, z + 1); nz++) {
      for (let nx = Math.max(0, x - 1); nx <= Math.min(size - 1, x + 1); nx++) {
        if (!room.cells.has(nz * size + nx)) around.add(nz * size + nx);
      }
    }
  }
  return around;
}

export function isBuried(grid: Grid, room: Room): boolean {
  const around = columnsAround(room, grid.size);
  let deep = 0;
  for (const cell of around) {
    const [x, z] = [cell % grid.size, Math.floor(cell / grid.size)];
    let solid = 0;
    while (solid < BURIED_DEPTH && isSolid(grid.get(x, room.ceiling + 1 + solid, z))) solid++;
    if (solid === BURIED_DEPTH) deep++;
  }
  return deep > around.size * BURIED_SHARE;
}

function hasDoorposts(grid: Grid, x: number, y: number, z: number, dx: number, dz: number): boolean {
  return [1, -1].every((way) => {
    for (let step = 1; step <= WIDEST_DOOR; step++) if (blocksWay(grid, x + dx * step * way, y + 1, z + dz * step * way)) return true;
    return false;
  });
}

function isDoorway(grid: Grid, room: Room, x: number, y: number, z: number): boolean {
  const above = (dx: number, dz: number) => ceilingAbove(grid, x + dx, y + HEADROOM, z + dz) ?? Infinity;
  const lintel = above(0, 0);
  if (lintel >= room.ceiling) return false;
  return (
    (above(1, 0) > lintel && above(-1, 0) > lintel && hasDoorposts(grid, x, y, z, 0, 1)) ||
    (above(0, 1) > lintel && above(0, -1) > lintel && hasDoorposts(grid, x, y, z, 1, 0))
  );
}

function liftLids(grid: Grid, skyline: Float32Array, room: Room, tops: Float32Array): void {
  const { size } = grid;
  const buried = isBuried(grid, room);
  if (buried) {
    for (let cell = 0; cell < tops.length; cell++) if (!room.cells.has(cell) && skyline[cell] > room.ceiling) tops[cell] = room.ceiling;
    return;
  }
  const left = new Map([...columnsAround(room, size)].map((cell) => [cell, EAVES]));
  for (const [cell, steps] of left) {
    const [x, z] = [cell % size, Math.floor(cell / size)];
    if (skyline[cell] <= room.ceiling) continue;
    const floor = floorNear(grid, x, room.floor, z);
    const roofed = floor !== null && isInside(grid, x, floor, z);
    const lid = roofed ? ceilingAbove(grid, x, floor + HEADROOM, z)! + 1 : 0;
    tops[cell] = lid > room.ceiling && lid <= room.ceiling + 2 ? lid : room.ceiling;
    const budget = roofed ? EAVES : steps - 1;
    if (budget < 0) continue;
    for (const [dx, dz] of SIDES) {
      const [nx, nz] = [x + dx, z + dz];
      const next = nz * size + nx;
      if (nx < 0 || nz < 0 || nx >= size || nz >= size || room.cells.has(next) || (left.get(next) ?? -1) >= budget) continue;
      left.delete(next);
      left.set(next, budget);
    }
  }
}

const groundOf = (room: Room, floor: number) => (Math.abs(floor - room.floor) <= 1 ? room.floor : floor);

function lowerCorners(grid: Grid, room: Room, sight: Sight, tops: Float32Array): void {
  const { size } = grid;
  const low = room.floor + LOW_WALL;
  const ahead = Math.max(Math.abs(sight.toward.x), Math.abs(sight.toward.z));
  const [stepX, stepZ] = [Math.round(sight.toward.x / ahead), Math.round(sight.toward.z / ahead)];
  const corners = [...columnsAround(room, size)].filter((cell) => {
    const [x, z] = [cell % size, Math.floor(cell / size)];
    if (tops[cell] <= low || room.cells.has((z + stepZ) * size + x + stepX)) return false;
    return SIDES.some(([dx, dz]) => tops[(z + dz) * size + x + dx] === low);
  });
  for (const cell of corners) tops[cell] = low;
}

export function lowerAllWalls(grid: Grid, room: Room, tops: Float32Array): void {
  for (const cell of columnsAround(room, grid.size)) tops[cell] = Math.min(tops[cell], room.floor + LOW_WALL);
}

export function ceilingToOpen(grid: Grid, at: Place, yaw: number): number | null {
  const place = { x: Math.floor(at.x), y: Math.floor(at.y + 0.1), z: Math.floor(at.z) };
  const room = enteredRoom(grid, place);
  if (room) return room.ceiling;
  const sight = sightFrom(yaw);
  return isHidden(grid, at, sight) ? (roomInFront(grid, skylineOf(grid), at, sight)?.ceiling ?? null) : null;
}

function lowerWallsInFront(grid: Grid, skyline: Float32Array, room: Room, open: Set<number>, sight: Sight, tops: Float32Array): void {
  const { size } = grid;
  const highest = skyline.reduce((a, b) => Math.max(a, b), 0);
  const lowered = new Map<number, number>();
  for (const [cell, floor] of room.cells) {
    for (const [ex, ez] of EDGES) {
      const [x, z] = [(cell % size) + 0.5 + ex, Math.floor(cell / size) + 0.5 + ez];
      const reach = Math.min(FARTHEST, (highest - floor) / sight.rise + WALL_DEPTH);
      for (let away = MARCH; away < reach; away += MARCH) {
        const [cx, cz] = [Math.floor(x + sight.toward.x * away), Math.floor(z + sight.toward.z * away)];
        if (cx < 0 || cz < 0 || cx >= size || cz >= size) break;
        const column = cz * size + cx;
        if (open.has(column) || Math.min(skyline[column], tops[column]) - floor <= (away - WALL_DEPTH) * sight.rise) continue;
        lowered.set(column, Math.max(lowered.get(column) ?? 0, groundOf(room, floor) + LOW_WALL));
      }
    }
  }
  for (const [column, top] of lowered) tops[column] = Math.min(tops[column], top);
}

export function openRoom(grid: Grid, skyline: Float32Array, room: Room, sight: Sight, tops: Float32Array): void {
  const { size } = grid;
  liftLids(grid, skyline, room, tops);
  const open = new Set<number>();
  for (const [cell, floor] of room.cells) {
    const [x, z] = [cell % size, Math.floor(cell / size)];
    if (isDoorway(grid, room, x, floor, z)) {
      tops[cell] = room.ceiling;
      continue;
    }
    open.add(cell);
    tops[cell] = Math.min(ceilingAbove(grid, x, floor + HEADROOM, z) ?? UNCUT, Math.max(room.ceiling, floor + HEADROOM));
  }
  lowerWallsInFront(grid, skyline, room, open, sight, tops);
  if (!isBuried(grid, room)) lowerCorners(grid, room, sight, tops);
}

function isRayBlocked(grid: Grid, { x, y, z }: Place, above: number, { toward, rise }: Sight, tops?: Float32Array): boolean {
  for (let away = 0.3; away < FARTHEST; away += 0.3) {
    const height = y + above + away * rise;
    if (height >= grid.height) return false;
    const [cx, cz] = [Math.floor(x + toward.x * away), Math.floor(z + toward.z * away)];
    if (covers(grid, cx, Math.floor(height), cz) && height < (tops?.[cz * grid.size + cx] ?? UNCUT)) return true;
  }
  return false;
}

export const isHidden = (grid: Grid, at: Place, sight: Sight, tops?: Float32Array): boolean =>
  isRayBlocked(grid, at, CHEST, sight, tops) || isRayBlocked(grid, at, HEAD, sight, tops);

export function roomInFront(grid: Grid, skyline: Float32Array, { x, y, z }: Place, { toward, rise }: Sight): Room | null {
  let last = -1;
  for (let away = MARCH; away < FARTHEST; away += MARCH) {
    const [cx, cz] = [Math.floor(x + toward.x * away), Math.floor(z + toward.z * away)];
    if (cx < 0 || cz < 0 || cx >= grid.size || cz >= grid.size) return null;
    const cell = cz * grid.size + cx;
    if (cell === last || skyline[cell] < y + CHEST + away * rise) continue;
    last = cell;
    for (const [dx, dz] of AT_AND_AROUND) {
      const room = enteredRoom(grid, { x: cx + dx, y: Math.floor(y + 0.1), z: cz + dz });
      if (room) return room;
    }
  }
  return null;
}

export function openAround(grid: Grid, { x, y, z }: Place, { toward, rise }: Sight, tops: Float32Array): void {
  const floor = Math.floor(y + 0.1);
  for (const [ox, oz] of WINDOW) {
    for (let away = MARCH; away < FARTHEST; away += MARCH) {
      const height = y + away * rise;
      if (height >= grid.height) break;
      const [cx, cz] = [Math.floor(x + ox + toward.x * away), Math.floor(z + oz + toward.z * away)];
      let blocked = false;
      for (let above = 0.2; above <= TALLEST && !blocked; above += 0.7) blocked = covers(grid, cx, Math.floor(height + above), cz);
      if (!blocked || cx < 0 || cz < 0 || cx >= grid.size || cz >= grid.size) continue;
      const cell = cz * grid.size + cx;
      tops[cell] = Math.min(tops[cell], Math.max(floor + LOW_WALL, Math.floor(y + (away - WALL_DEPTH) * rise)));
    }
  }
}
