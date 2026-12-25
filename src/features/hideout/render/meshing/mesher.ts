import type { Vec3 } from "../../protocol.ts";
import { cellAt, type CompiledQuad, type Grid, isInside, NO_GROUP, type PlacedModel } from "./compiled.ts";
import { type Island, isOnIsland } from "./island.ts";
import type { LightMap } from "./light.ts";
import { type Buffers, VertexSink } from "./vertex-sink.ts";

export interface Bounds {
  from: Vec3;
  to: Vec3;
}

export interface Halo {
  at: Vec3;
  color: Vec3;
  column: [x: number, z: number];
}

export interface MeshResult {
  solid: Buffers | null;
  translucent: Buffers | null;
  halos: Halo[];
}

const OFFSETS: Vec3[] = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];
const SECTION_LIGHT = 12;
const DARKEST = 0.36;

interface Soft {
  sky: number;
  block: number;
  open: number;
}

export class Mesher {
  private readonly grid: Grid;
  private readonly light: LightMap;
  private readonly island: Island | null;
  private solid = new VertexSink();
  private translucent = new VertexSink();
  private halos: Halo[] = [];
  private readonly soft: Soft = { sky: 0, block: 0, open: 0 };

  constructor(grid: Grid, light: LightMap, island: Island | null) {
    this.grid = grid;
    this.light = light;
    this.island = island;
  }

  blocks({ from, to }: Bounds): MeshResult {
    for (let y = from[1]; y < to[1]; y++) {
      for (let z = from[2]; z < to[2]; z++) for (let x = from[0]; x < to[0]; x++) this.addBlock(x, y, z);
    }
    if (from[1] === 0) this.addUnderside(from, to);
    return this.finish();
  }

  pieces(pieces: PlacedModel[]): MeshResult {
    for (const { at, quads, halo, wall } of pieces) {
      if (!this.isShown(...at)) continue;
      for (const quad of quads) this.addQuad(quad, ...at, 1, wall);
      this.addHalo(quads, halo, at, wall);
    }
    return this.finish();
  }

  private addUnderside([x0, y, z0]: Vec3, [x1, , z1]: Vec3): void {
    const corners: Vec3[] = [[x0, y, z1], [x0, y, z0], [x1, y, z0], [x1, y, z1]];
    for (const [x, , z] of corners) {
      this.solid.vertex(x, y, z, 0);
      this.solid.surface(0, 0, [0, -1, 0], 0, 0);
      this.solid.light(0, 0, 1);
    }
    this.solid.quad(false);
  }

  private finish(): MeshResult {
    const result = { solid: this.solid.finish(), translucent: this.translucent.finish(), halos: this.halos };
    [this.solid, this.translucent, this.halos] = [new VertexSink(), new VertexSink(), []];
    return result;
  }

  private isShown(x: number, y: number, z: number): boolean {
    return isInside(this.grid, x, y, z) && (!this.island || isOnIsland(this.island, x, y, z));
  }

  private modelAt(x: number, y: number, z: number) {
    return this.grid.models[this.grid.cells[cellAt(this.grid, x, y, z)]];
  }

  private addBlock(x: number, y: number, z: number): void {
    const model = this.modelAt(x, y, z);
    if (!model.quads.length || !this.isShown(x, y, z)) return;
    const shown = [0, 1, 2, 3, 4, 5].map((side) => this.neighbour(x, y, z, side));
    const above = shown[1];
    const quads = model.raised && above?.raised && above.fills.some((group) => model.fills.includes(group)) ? model.raised : model.quads;
    const tone = model.natural ? 1 - (((x * 7919) ^ (z * 104729) ^ (y * 1299709)) & 15) / 190 : 1;
    let visible = false;
    for (const quad of quads) {
      const next = quad.side < 0 ? null : shown[quad.side];
      if (next && (next.occludes || (quad.group !== NO_GROUP && next.fills.includes(quad.group)))) continue;
      if (quad.side === 0 && y === 0 && !this.island) continue;
      this.addQuad(quad, x, y, z, tone, model.wall);
      visible = true;
    }
    if (visible) this.addHalo(quads, model.halo, [x, y, z], model.wall);
  }

  private neighbour(x: number, y: number, z: number, side: number) {
    const [dx, dy, dz] = OFFSETS[side];
    return this.isShown(x + dx, y + dy, z + dz) ? this.modelAt(x + dx, y + dy, z + dz) : null;
  }

  private addHalo(quads: CompiledQuad[], color: Vec3 | null, [x, y, z]: Vec3, wall: number): void {
    if (!color) return;
    const glowing = quads.filter((quad) => quad.glow > 0.4);
    if (!glowing.length) return;
    const center = [0, 1, 2].map((axis) => {
      const parts = glowing.flatMap((quad) => [0, 1, 2, 3].map((corner) => quad.corners[corner * 3 + axis]));
      return (Math.min(...parts) + Math.max(...parts)) / 2;
    });
    this.halos.push({ at: [x + center[0], y + center[1], z + center[2]], color, column: wall ? [x + OFFSETS[wall][0], z + OFFSETS[wall][2]] : [x, z] });
  }

  private addQuad(quad: CompiledQuad, x: number, y: number, z: number, tone: number, wall: number): void {
    const sink = quad.translucent ? this.translucent : this.solid;
    const open = [0, 0, 0, 0];
    for (let corner = 0; corner < 4; corner++) {
      const [px, py, pz] = [x + quad.corners[corner * 3], y + quad.corners[corner * 3 + 1], z + quad.corners[corner * 3 + 2]];
      this.sample(px + quad.normal[0] * 0.5, py + quad.normal[1] * 0.5, pz + quad.normal[2] * 0.5);
      open[corner] = this.soft.open;
      sink.vertex(px, py, pz, quad.layer);
      sink.surface(quad.uv[corner * 2], quad.uv[corner * 2 + 1], quad.normal, quad.glow, wall);
      sink.light(this.soft.sky, this.soft.block, (DARKEST + (1 - DARKEST) * this.soft.open) * tone);
    }
    sink.quad(open[0] + open[2] < open[1] + open[3]);
  }

  private sample(x: number, y: number, z: number): void {
    const [left, bottom, back] = [Math.floor(x - 0.499), Math.floor(y - 0.499), Math.floor(z - 0.499)];
    const [dx, dy, dz] = [x - 0.5 - left, y - 0.5 - bottom, z - 0.5 - back];
    let [sky, block, open] = [0, 0, 0];
    for (let corner = 0; corner < 8; corner++) {
      const [ox, oy, oz] = [corner & 1, (corner >> 1) & 1, corner >> 2];
      const weight = (ox ? dx : 1 - dx) * (oy ? dy : 1 - dy) * (oz ? dz : 1 - dz);
      if (weight < 0.01) continue;
      const [cx, cy, cz] = [left + ox, bottom + oy, back + oz];
      if (!this.isShown(cx, cy, cz)) {
        sky += SECTION_LIGHT * weight;
        open += weight;
        continue;
      }
      const cell = cellAt(this.grid, cx, cy, cz);
      if (this.grid.models[this.grid.cells[cell]].occludes) continue;
      sky += this.light.sky[cell] * weight;
      block += this.light.block[cell] * weight;
      open += weight;
    }
    this.soft.open = Math.min(1, open);
    this.soft.sky = open > 0.01 ? sky / open : 0;
    this.soft.block = open > 0.01 ? block / open : 0;
  }
}
