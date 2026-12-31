import type { Vec3 } from "../../protocol.ts";

export interface CompiledQuad {
  corners: number[];
  uv: number[];
  normal: Vec3;
  layer: number;
  side: number;
  glow: number;
  translucent: boolean;
  group: number;
}

export interface CompiledModel {
  quads: CompiledQuad[];
  raised: CompiledQuad[] | null;
  occludes: boolean;
  dims: boolean;
  natural: boolean;
  fills: number[];
  light: number;
  halo: Vec3 | null;
  wall: number;
}

export interface PlacedModel {
  at: Vec3;
  quads: CompiledQuad[];
  halo: Vec3 | null;
  wall: number;
}

export interface Grid {
  size: number;
  height: number;
  cells: Uint16Array;
  models: CompiledModel[];
}

export const NO_GROUP = -1;

export const cellAt = ({ size }: Grid, x: number, y: number, z: number): number => (y * size + z) * size + x;

export const isInside = ({ size, height }: Grid, x: number, y: number, z: number): boolean =>
  x >= 0 && y >= 0 && z >= 0 && x < size && y < height && z < size;
