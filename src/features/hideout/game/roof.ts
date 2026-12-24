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
