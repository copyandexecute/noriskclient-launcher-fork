import type { Vec3 } from "../../protocol.ts";
import { boxFace, FACES, type FaceName, type Quad, rotated, turnedY, UNCULLED } from "./quad.ts";

type Skin = string | (Partial<Record<FaceName, string>> & { side?: string; end?: string });

const textureOn = (face: FaceName, skin: Skin): string | undefined => {
  if (typeof skin === "string") return skin;
  const vertical = face === "up" || face === "down";
  return skin[face] ?? (vertical ? skin.end : skin.side) ?? skin.side;
};

export function box(from: Vec3, to: Vec3, skin: Skin): Quad[] {
  return FACES.flatMap(({ name }) => {
    const texture = textureOn(name, skin);
    return texture ? [boxFace(name, from, to, texture)] : [];
  });
}

export const cube = (skin: Skin): Quad[] => box([0, 0, 0], [16, 16, 16], skin);

export const post = (width: number, bottom: number, top: number, skin: Skin, x = 8, z = 8): Quad[] =>
  box([x - width / 2, bottom, z - width / 2], [x + width / 2, top, z + width / 2], skin);

export function bothSides(quads: Quad[]): Quad[] {
  return quads.flatMap((quad) => [
    { ...quad, side: UNCULLED },
    {
      ...quad,
      corners: [...quad.corners].reverse(),
      uv: [...quad.uv].reverse(),
      normal: quad.normal.map((part) => -part) as Vec3,
      side: UNCULLED,
    },
  ]);
}

const upright = (texture: string, z: number, height = 16): Quad[] =>
  bothSides([boxFace("south", [0, 0, 0], [16, height, z], texture)]);

const standing = (quads: Quad[]): Quad[] => quads.map((quad) => ({ ...quad, normal: [0, 1, 0] }));

export function cross(texture: string): Quad[] {
  const sheet = upright(texture, 8);
  return standing([45, -45].flatMap((angle) => rotated(sheet, 1, angle, [0.5, 0.5, 0.5])));
}

export function rows(texture: string): Quad[] {
  const sheets = [...upright(texture, 4), ...upright(texture, 12)];
  return standing([...sheets, ...turnedY(sheets, 1)]);
}

export const decal = (texture: string, height = 0.4): Quad[] =>
  [boxFace("up", [0, 0, 0], [16, height, 16], texture)].map((quad) => ({ ...quad, side: UNCULLED }));

export function wallDecal(face: FaceName, texture: string): Quad[] {
  const [inset, far] = [0.6, 15.4];
  return bothSides([boxFace(face, [face === "west" ? inset : 0, face === "down" ? inset : 0, face === "north" ? inset : 0], [face === "east" ? far : 16, face === "up" ? far : 16, face === "south" ? far : 16], texture)]);
}

const QUARTERS: Record<string, number> = { north: 0, east: 1, south: 2, west: 3 };

export const facingTurn = (facing = "north"): number => QUARTERS[facing] ?? 0;

export const faced = (quads: Quad[], facing?: string): Quad[] => turnedY(quads, facingTurn(facing));

const CENTER: Vec3 = [0.5, 0.5, 0.5];

export function aimed(quads: Quad[], facing = "up"): Quad[] {
  if (facing === "up") return quads;
  if (facing === "down") return rotated(quads, 0, 180, CENTER);
  return turnedY(rotated(quads, 0, -90, CENTER), facingTurn(facing));
}

export const alongAxis = (quads: Quad[], axis = "y"): Quad[] =>
  axis === "y" ? quads : aimed(quads, axis === "x" ? "east" : "south");

export const spun = (quads: Quad[], rotation = "0"): Quad[] => rotated(quads, 1, Number(rotation) * -22.5, CENTER);

export const shifted = (quads: Quad[], offset: Vec3): Quad[] =>
  quads.map((quad) => ({
    ...quad,
    corners: quad.corners.map((corner) => corner.map((part, axis) => part + offset[axis] / 16) as Vec3),
    side: UNCULLED,
  }));
