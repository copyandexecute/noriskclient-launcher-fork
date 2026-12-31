import type { Vec3 } from "../../protocol.ts";
import { cube } from "./boxes.ts";
import { boxFace, type FaceName, type Quad, rotated, UNCULLED, type UvRect } from "./quad.ts";

interface JsonFace {
  uv?: UvRect;
  texture: string;
  rotation?: number;
}

interface JsonRotation {
  origin: Vec3;
  axis?: "x" | "y" | "z";
  angle?: number;
  x?: number;
  y?: number;
  z?: number;
  rescale?: boolean;
}

interface JsonElement {
  from: Vec3;
  to: Vec3;
  rotation?: JsonRotation;
  light_emission?: number;
  faces: Partial<Record<FaceName, JsonFace>>;
}

export interface JsonModel {
  parent?: string;
  textures?: Record<string, string>;
  elements?: JsonElement[];
}

const AXES = ["x", "y", "z"] as const;

export function textureName(reference: string): string {
  const [space, path] = reference.includes(":") ? reference.split(":") : ["minecraft", reference];
  const name = path.replace(/^(block|item)\//, "");
  return space === "minecraft" ? name : `${space}:${name}`;
}

function lookedUp(reference: string, textures: Record<string, string>): string {
  let found = reference;
  for (let depth = 0; found.startsWith("#") && depth < 8; depth++) found = textures[found.slice(1)] ?? "minecraft:block/stone";
  return textureName(found);
}

function turnedElement(quads: Quad[], rotation?: JsonRotation): Quad[] {
  if (!rotation) return quads;
  const origin = rotation.origin.map((part) => part / 16) as Vec3;
  return AXES.reduce((result, axis, index) => {
    const angle = rotation.axis === axis ? (rotation.angle ?? 0) : (rotation[axis] ?? 0);
    return angle ? rotated(result, index as 0 | 1 | 2, angle, origin, rotation.rescale) : result;
  }, quads);
}

function elementQuads(element: JsonElement, textures: Record<string, string>): Quad[] {
  const quads = Object.entries(element.faces).map(([face, { uv, texture, rotation = 0 }]) =>
    boxFace(face as FaceName, element.from, element.to, lookedUp(texture, textures), uv, rotation / 90),
  );
  const glow = (element.light_emission ?? 0) / 15;
  return turnedElement(quads, element.rotation).map((quad) => ({ ...quad, glow, side: UNCULLED }));
}

export function jsonModelQuads(model: JsonModel): Quad[] {
  const textures = model.textures ?? {};
  if (model.elements) return model.elements.flatMap((element) => elementQuads(element, textures));
  const side = (name: string) => lookedUp(textures[name] ?? textures.all ?? textures.side ?? "minecraft:block/stone", textures);
  return cube({ up: side("up"), down: side("down"), north: side("north"), south: side("south"), west: side("west"), east: side("east") });
}
