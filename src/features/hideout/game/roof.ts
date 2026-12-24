import { isRoof } from "./block-shape.ts";
import type { Grid } from "./movement.ts";

const HIGHEST_ROOF = 24;
const HEAD = 1.8;
const AROUND = [-1, 0, 1];
const ENTER_COUNT = 6;
const LEAVE_COUNT = 3;

function coveredAt(grid: Grid, x: number, from: number, z: number): boolean {
  for (let y = from; y < Math.min(grid.height, from + HIGHEST_ROOF); y++) {
    if (isRoof(grid.get(x, y, z))) return true;
  }
  return false;
}

export function isIndoors(grid: Grid, x: number, y: number, z: number, wasIndoors: boolean): boolean {
  const [bx, by, bz] = [Math.floor(x), Math.floor(y + HEAD), Math.floor(z)];
  let covered = 0;
  for (const dx of AROUND) for (const dz of AROUND) if (coveredAt(grid, bx + dx, by, bz + dz)) covered++;
  return covered > (wasIndoors ? LEAVE_COUNT : ENTER_COUNT);
}

const CHEST = 0.9;
const VIEW_STEP = 0.5;
const BESIDE = [-0.8, 0, 0.8];

function viewBlockedAt(grid: Grid, x: number, y: number, z: number): number {
  for (let up = VIEW_STEP; up < HIGHEST_ROOF; up += VIEW_STEP) {
    if (isRoof(grid.get(Math.floor(x), Math.floor(y + CHEST + up), Math.floor(z + up)))) return CHEST + up;
  }
  return Infinity;
}

export function heightInView(grid: Grid, x: number, y: number, z: number): number | null {
  const [, height] = BESIDE.map((dx) => viewBlockedAt(grid, x + dx, y, z)).sort((a, b) => a - b);
  return height === Infinity ? null : height;
}
