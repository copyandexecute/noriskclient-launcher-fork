import type { Vec3 } from "../../protocol.ts";
import type { ParsedState } from "./block-state.ts";
import { FACES } from "./quad.ts";

const ON_WALLS = /(^|_)wall_(torch|sign|banner|head|skull|fan)$|^(ladder|tripwire_hook)$/;
const ON_ANY_SIDE = /^(lever|.*_button)$/;
const CLINGING = /^(vine|glow_lichen|sculk_vein|resin_clump)$/;
const SIDES = ["north", "south", "west", "east"];
const FLUSH = 0.05;
const THICKEST = 0.35;
const LOWEST = 0.02;

const NO_WALL = 0;

const sideNamed = (name: string) => FACES.findIndex((face) => face.name === name);
const across = (side: number) => side ^ 1;

export function wallBehind({ name, props }: ParsedState): number {
  if (CLINGING.test(name)) return Math.max(NO_WALL, sideNamed(SIDES.find((side) => props[side] === "true") ?? ""));
  const hangs = ON_WALLS.test(name) || (ON_ANY_SIDE.test(name) && props.face === "wall");
  return hangs && props.facing ? across(sideNamed(props.facing)) : NO_WALL;
}

export function wallTouched(corners: Vec3[]): number {
  if (!corners.length || Math.min(...corners.map(([, y]) => y)) < LOWEST) return NO_WALL;
  for (const axis of [0, 2]) {
    const parts = corners.map((corner) => corner[axis]);
    const [low, high] = [Math.min(...parts), Math.max(...parts)];
    if (high - low > THICKEST) continue;
    const [name, opposite] = axis === 0 ? ["west", "east"] : ["north", "south"];
    if (low < FLUSH) return sideNamed(name);
    if (high > 1 - FLUSH) return sideNamed(opposite);
  }
  return NO_WALL;
}
