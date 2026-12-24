import type { Grid } from "./compiled.ts";

export const FULL_LIGHT = 15;

export interface LightMap {
  sky: Uint8Array;
  block: Uint8Array;
}

class CellQueue {
  private cells = new Int32Array(1 << 16);
  private length = 0;
  private next = 0;

  push(cell: number): void {
    if (this.length === this.cells.length) {
      const larger = new Int32Array(this.length * 2);
      larger.set(this.cells);
      this.cells = larger;
    }
    this.cells[this.length++] = cell;
  }

  pop(): number {
    return this.next < this.length ? this.cells[this.next++] : -1;
  }
}

function spread(grid: Grid, light: Uint8Array, queue: CellQueue): void {
  const { size, height, cells, models } = grid;
  const layer = size * size;
  const reach = (cell: number, level: number) => {
    const model = models[cells[cell]];
    const arriving = level - (model.dims ? 2 : 1);
    if (model.occludes || light[cell] >= arriving) return;
    light[cell] = arriving;
    if (arriving > 1) queue.push(cell);
  };
  for (let cell = queue.pop(); cell >= 0; cell = queue.pop()) {
    const level = light[cell];
    const x = cell % size;
    const z = Math.floor(cell / size) % size;
    const y = Math.floor(cell / layer);
    if (x > 0) reach(cell - 1, level);
    if (x < size - 1) reach(cell + 1, level);
    if (z > 0) reach(cell - size, level);
    if (z < size - 1) reach(cell + size, level);
    if (y > 0) reach(cell - layer, level);
    if (y < height - 1) reach(cell + layer, level);
  }
}

function skyFloor(grid: Grid): Int16Array {
  const { size, height, cells, models } = grid;
  const layer = size * size;
  const floors = new Int16Array(layer);
  for (let column = 0; column < layer; column++) {
    let y = height - 1;
    while (y >= 0) {
      const model = models[cells[y * layer + column]];
      if (model.occludes || model.dims) break;
      y--;
    }
    floors[column] = y + 1;
  }
  return floors;
}

function skyLight(grid: Grid): Uint8Array {
  const { size, height } = grid;
  const layer = size * size;
  const light = new Uint8Array(layer * height);
  const floors = skyFloor(grid);
  const queue = new CellQueue();
  const floorAt = (x: number, z: number) => (x < 0 || z < 0 || x >= size || z >= size ? 0 : floors[z * size + x]);
  for (let column = 0; column < layer; column++) {
    const [x, z, floor] = [column % size, Math.floor(column / size), floors[column]];
    for (let y = floor; y < height; y++) light[y * layer + column] = FULL_LIGHT;
    const shaded = Math.max(floor + 1, floorAt(x - 1, z), floorAt(x + 1, z), floorAt(x, z - 1), floorAt(x, z + 1));
    for (let y = floor; y < Math.min(shaded, height); y++) queue.push(y * layer + column);
  }
  spread(grid, light, queue);
  return light;
}

function blockLight(grid: Grid): Uint8Array {
  const light = new Uint8Array(grid.cells.length);
  const queue = new CellQueue();
  const levels = grid.models.map((model) => model.light);
  for (let cell = 0; cell < grid.cells.length; cell++) {
    const level = levels[grid.cells[cell]];
    if (!level) continue;
    light[cell] = level;
    queue.push(cell);
  }
  spread(grid, light, queue);
  return light;
}

export const computeLight = (grid: Grid): LightMap => ({ sky: skyLight(grid), block: blockLight(grid) });
