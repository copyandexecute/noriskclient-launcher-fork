import type { Vec3 } from "../../protocol.ts";

export type FaceName = "down" | "up" | "north" | "south" | "west" | "east";

export const FACES: { name: FaceName; normal: Vec3 }[] = [
  { name: "down", normal: [0, -1, 0] },
  { name: "up", normal: [0, 1, 0] },
  { name: "north", normal: [0, 0, -1] },
  { name: "south", normal: [0, 0, 1] },
  { name: "west", normal: [-1, 0, 0] },
  { name: "east", normal: [1, 0, 0] },
];

export const UNCULLED = -1;

export interface Quad {
  corners: Vec3[];
  uv: [number, number][];
  normal: Vec3;
  texture: string;
  side: number;
  glow: number;
  translucent: boolean;
}

export type UvRect = [number, number, number, number];

const faceCorners = (face: FaceName, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3): Vec3[] =>
  ({
    down: [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]],
    up: [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]],
    north: [[x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0]],
    south: [[x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1]],
    west: [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]],
    east: [[x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0]],
  })[face] as Vec3[];

const naturalUv = (face: FaceName, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3): UvRect =>
  ({
    down: [x0, 16 - z1, x1, 16 - z0],
    up: [x0, z0, x1, z1],
    north: [16 - x1, 16 - y1, 16 - x0, 16 - y0],
    south: [x0, 16 - y1, x1, 16 - y0],
    west: [z0, 16 - y1, z1, 16 - y0],
    east: [16 - z1, 16 - y1, 16 - z0, 16 - y0],
  })[face] as UvRect;

const inTile = (value: number) => Math.max(0, Math.min(16, value));

export function boxFace(face: FaceName, from: Vec3, to: Vec3, texture: string, uv = naturalUv(face, from, to), turns = 0): Quad {
  const [u0, v0, u1, v1] = uv.map(inTile);
  const around: [number, number][] = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];
  const normal = FACES.find(({ name }) => name === face)!.normal;
  const corners = faceCorners(face, from, to).map(([x, y, z]): Vec3 => [x / 16, y / 16, z / 16]);
  return {
    corners,
    uv: around.map((_, i) => around[(i + turns) % 4]),
    normal,
    texture,
    side: boundarySide(corners, normal),
    glow: 0,
    translucent: false,
  };
}

const CLOSE = 1e-4;

export function boundarySide(corners: Vec3[], normal: Vec3): number {
  const side = FACES.findIndex((face) => face.normal.every((part, axis) => Math.abs(part - normal[axis]) < CLOSE));
  if (side < 0) return UNCULLED;
  const axis = FACES[side].normal.findIndex((part) => part !== 0);
  const wall = FACES[side].normal[axis] > 0 ? 1 : 0;
  return corners.every((corner) => Math.abs(corner[axis] - wall) < CLOSE) ? side : UNCULLED;
}

export function moved(quads: Quad[], place: (point: Vec3) => Vec3): Quad[] {
  const origin = place([0, 0, 0]);
  return quads.map((quad) => {
    const corners = quad.corners.map(place);
    const turned = place(quad.normal);
    const normal: Vec3 = [turned[0] - origin[0], turned[1] - origin[1], turned[2] - origin[2]];
    return { ...quad, corners, normal, side: boundarySide(corners, normal) };
  });
}

export function turnedY(quads: Quad[], quarters: number): Quad[] {
  let result = quads;
  for (let i = 0; i < (quarters & 3); i++) result = moved(result, ([x, y, z]) => [1 - z, y, x]);
  return result;
}

export function rotated(quads: Quad[], axis: 0 | 1 | 2, degrees: number, origin: Vec3, rescale = false): Quad[] {
  const angle = (degrees * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const [a, b] = [(axis + 1) % 3, (axis + 2) % 3];
  const stretch = rescale ? 1 / Math.max(Math.abs(sin), Math.abs(cos)) : 1;
  const turn = (point: Vec3, center: Vec3, scale: number): Vec3 => {
    const result: Vec3 = [...point];
    const [da, db] = [(point[a] - center[a]) * scale, (point[b] - center[b]) * scale];
    result[a] = center[a] + da * cos - db * sin;
    result[b] = center[b] + da * sin + db * cos;
    return result;
  };
  return quads.map((quad) => {
    const corners = quad.corners.map((corner) => turn(corner, origin, stretch));
    const normal = turn(quad.normal, [0, 0, 0], 1);
    return { ...quad, corners, normal, side: boundarySide(corners, normal) };
  });
}
