import type { SkinVariant } from "../types/localSkin";

export const SKIN_SIZE = 64;
export const SKIN_PARTS = ["head", "body", "rightArm", "leftArm", "rightLeg", "leftLeg"] as const;
export const SKIN_FACES = ["top", "bottom", "right", "front", "left", "back"] as const;

export type SkinPart = (typeof SKIN_PARTS)[number];
export type SkinFace = (typeof SKIN_FACES)[number];
export type SkinLayer = "base" | "outer";
export type SkinPixels = Uint8ClampedArray<ArrayBuffer>;
export type Rgba = readonly [number, number, number, number];

export interface Point {
  x: number;
  y: number;
}

export interface Rect extends Point {
  width: number;
  height: number;
}

export type SkinFaces = Record<SkinFace, Rect>;

interface Box {
  base: Point;
  outer: Point;
  width: number;
  height: number;
  depth: number;
}

const LIMB = { width: 4, height: 12, depth: 4 };
const LEGACY_HEIGHT = 32;
const TRANSPARENT: Rgba = [0, 0, 0, 0];

const BOXES: Record<SkinPart, Box> = {
  head: { base: { x: 0, y: 0 }, outer: { x: 32, y: 0 }, width: 8, height: 8, depth: 8 },
  body: { base: { x: 16, y: 16 }, outer: { x: 16, y: 32 }, width: 8, height: 12, depth: 4 },
  rightArm: { base: { x: 40, y: 16 }, outer: { x: 40, y: 32 }, ...LIMB },
  leftArm: { base: { x: 32, y: 48 }, outer: { x: 48, y: 48 }, ...LIMB },
  rightLeg: { base: { x: 0, y: 16 }, outer: { x: 0, y: 32 }, ...LIMB },
  leftLeg: { base: { x: 16, y: 48 }, outer: { x: 0, y: 48 }, ...LIMB },
};

function boxWidth(part: SkinPart, variant: SkinVariant): number {
  const isSlimArm = variant === "slim" && (part === "rightArm" || part === "leftArm");
  return isSlimArm ? 3 : BOXES[part].width;
}

export function partRegion(part: SkinPart, layer: SkinLayer, variant: SkinVariant): Rect {
  const { height, depth, [layer]: origin } = BOXES[part];
  return { ...origin, width: 2 * (depth + boxWidth(part, variant)), height: depth + height };
}

export function partFaces(part: SkinPart, layer: SkinLayer, variant: SkinVariant): SkinFaces {
  const { height, depth, [layer]: { x, y } } = BOXES[part];
  const width = boxWidth(part, variant);
  return {
    top: { x: x + depth, y, width, height: depth },
    bottom: { x: x + depth + width, y, width, height: depth },
    right: { x, y: y + depth, width: depth, height },
    front: { x: x + depth, y: y + depth, width, height },
    left: { x: x + depth + width, y: y + depth, width: depth, height },
    back: { x: x + 2 * depth + width, y: y + depth, width, height },
  };
}

export function faceAt(faces: SkinFaces, { x, y }: Point): Rect | undefined {
  return Object.values(faces).find(
    (face) => x >= face.x && y >= face.y && x < face.x + face.width && y < face.y + face.height,
  );
}

export function readPixel(pixels: SkinPixels, { x, y }: Point): Rgba {
  const index = (y * SKIN_SIZE + x) * 4;
  return [pixels[index], pixels[index + 1], pixels[index + 2], pixels[index + 3]];
}

function writePixel(pixels: SkinPixels, { x, y }: Point, color: Rgba): void {
  pixels.set(color, (y * SKIN_SIZE + x) * 4);
}

function isSameColor(first: Rgba, second: Rgba): boolean {
  return first.every((channel, index) => channel === second[index]);
}

function paintDot(pixels: SkinPixels, faces: SkinFaces, center: Point, size: number, color: Rgba): void {
  const offset = Math.floor((size - 1) / 2);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const point = { x: center.x - offset + column, y: center.y - offset + row };
      if (faceAt(faces, point)) writePixel(pixels, point, color);
    }
  }
}

export function paintLine(
  pixels: SkinPixels,
  faces: SkinFaces,
  from: Point,
  to: Point,
  size: number,
  color: Rgba | null,
): void {
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1);
  for (let step = 0; step <= steps; step++) {
    const point = {
      x: Math.round(from.x + ((to.x - from.x) * step) / steps),
      y: Math.round(from.y + ((to.y - from.y) * step) / steps),
    };
    paintDot(pixels, faces, point, size, color ?? TRANSPARENT);
  }
}

export function fillArea(pixels: SkinPixels, faces: SkinFaces, start: Point, color: Rgba): boolean {
  const face = faceAt(faces, start);
  const replaced = readPixel(pixels, start);
  if (!face || isSameColor(replaced, color)) return false;

  const open = [start];
  for (let point = open.pop(); point; point = open.pop()) {
    if (faceAt(faces, point) !== face || !isSameColor(readPixel(pixels, point), replaced)) continue;
    writePixel(pixels, point, color);
    const { x, y } = point;
    open.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
  }
  return true;
}

function copyFace(source: SkinPixels, from: Rect, target: SkinPixels, to: Rect, mirrored = false): void {
  for (let row = 0; row < to.height; row++) {
    for (let column = 0; column < to.width; column++) {
      const sourceColumn = Math.min(column, from.width - 1);
      const x = from.x + (mirrored ? from.width - 1 - sourceColumn : sourceColumn);
      writePixel(target, { x: to.x + column, y: to.y + row }, readPixel(source, { x, y: from.y + row }));
    }
  }
}

export function changeVariant(pixels: SkinPixels, from: SkinVariant, to: SkinVariant): SkinPixels {
  const changed = pixels.slice();
  for (const part of ["rightArm", "leftArm"] as const) {
    for (const layer of ["base", "outer"] as const) {
      const region = partRegion(part, layer, "classic");
      for (let row = 0; row < region.height; row++) {
        const start = ((region.y + row) * SKIN_SIZE + region.x) * 4;
        changed.fill(0, start, start + region.width * 4);
      }
      const source = partFaces(part, layer, from);
      const target = partFaces(part, layer, to);
      for (const face of SKIN_FACES) copyFace(pixels, source[face], changed, target[face]);
    }
  }
  return changed;
}

function mirrorLimb(pixels: SkinPixels, from: SkinPart, to: SkinPart): void {
  const source = partFaces(from, "base", "classic");
  const target = partFaces(to, "base", "classic");
  for (const face of SKIN_FACES) {
    const opposite = face === "right" ? "left" : face === "left" ? "right" : face;
    copyFace(pixels, source[opposite], pixels, target[face], true);
  }
}

function clearSolidHat(pixels: SkinPixels): void {
  const { x, y, width, height } = partRegion("head", "outer", "classic");
  const points = Array.from({ length: width * height }, (_, index) => ({
    x: x + (index % width),
    y: y + Math.floor(index / width),
  }));
  if (points.some((point) => readPixel(pixels, point)[3] < 128)) return;
  for (const point of points) writePixel(pixels, point, TRANSPARENT);
}

export function toEditablePixels(image: Uint8ClampedArray, height: number): SkinPixels {
  const pixels: SkinPixels = new Uint8ClampedArray(SKIN_SIZE * SKIN_SIZE * 4);
  pixels.set(image);
  if (height === LEGACY_HEIGHT) {
    clearSolidHat(pixels);
    mirrorLimb(pixels, "rightArm", "leftArm");
    mirrorLimb(pixels, "rightLeg", "leftLeg");
  }
  return pixels;
}

export function hexToRgba(hex: string): Rgba {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255, 255];
}

export function rgbaToHex([red, green, blue]: Rgba): string {
  return `#${[red, green, blue].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}
