import type { CompiledModel, Grid, PlacedModel } from "./compiled.ts";
import type { Island } from "./island.ts";
import { computeLight, type LightMap } from "./light.ts";
import { type Bounds, Mesher, type MeshResult } from "./mesher.ts";

const SECTION = 16;
export const PIECES = "pieces";

export class MeshedWorld {
  light: LightMap;
  private readonly grid: Grid;
  private readonly island: Island | null;
  private pieces: PlacedModel[];

  constructor(grid: Grid, island: Island | null, pieces: PlacedModel[]) {
    this.grid = grid;
    this.island = island;
    this.pieces = pieces;
    this.light = computeLight(grid);
  }

  sections(near: [number, number]): string[] {
    if (this.island) return ["island"];
    const count = Math.ceil(this.grid.size / SECTION);
    const distance = ([x, z]: [number, number]) => Math.hypot((x + 0.5) * SECTION - near[0], (z + 0.5) * SECTION - near[1]);
    return Array.from({ length: count * count }, (_, i): [number, number] => [i % count, Math.floor(i / count)])
      .sort((a, b) => distance(a) - distance(b))
      .map(([x, z]) => `${x},${z}`);
  }

  mesh(section: string): MeshResult {
    return this.mesher().blocks(this.boundsOf(section));
  }

  meshPieces(pieces = this.pieces): MeshResult {
    this.pieces = pieces;
    return this.mesher().pieces(pieces);
  }

  change(models: CompiledModel[], changes: [number, number][]): string[] {
    this.grid.models.push(...models);
    for (const [cell, model] of changes) this.grid.cells[cell] = model;
    const before = this.light;
    this.light = computeLight(this.grid);
    return [...this.touched(changes, before)];
  }

  private mesher(): Mesher {
    return new Mesher(this.grid, this.light, this.island);
  }

  private touched(changes: [number, number][], before: LightMap): Set<string> {
    const { size } = this.grid;
    const sections = new Set<string>();
    const mark = (cell: number) => {
      const [x, z] = [cell % size, Math.floor(cell / size) % size];
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) sections.add(this.sectionAt(x + dx, z + dz));
    };
    changes.forEach(([cell]) => mark(cell));
    for (let cell = 0; cell < this.grid.cells.length; cell++) {
      if (this.light.sky[cell] !== before.sky[cell] || this.light.block[cell] !== before.block[cell]) mark(cell);
    }
    return sections;
  }

  private sectionAt(x: number, z: number): string {
    const inWorld = (at: number) => Math.max(0, Math.min(this.grid.size - 1, at));
    return `${Math.floor(inWorld(x) / SECTION)},${Math.floor(inWorld(z) / SECTION)}`;
  }

  private boundsOf(section: string): Bounds {
    const { size, height } = this.grid;
    if (this.island) {
      const { x, z, radius } = this.island;
      const [low, high] = [(at: number) => Math.max(0, Math.floor(at - radius - 1)), (at: number) => Math.min(size, Math.ceil(at + radius + 1))];
      return { from: [low(x), 0, low(z)], to: [high(x), height, high(z)] };
    }
    const [sx, sz] = section.split(",").map(Number);
    return {
      from: [sx * SECTION, 0, sz * SECTION],
      to: [Math.min(size, (sx + 1) * SECTION), height, Math.min(size, (sz + 1) * SECTION)],
    };
  }
}
