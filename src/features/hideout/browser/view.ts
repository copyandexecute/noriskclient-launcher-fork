import { blocksShown, LOOK } from "../game/look.ts";
import type { Vec3 } from "../protocol.ts";
import type { Dollhouse } from "./dollhouse.ts";

export interface View {
  target: Vec3;
  yaw: number;
  pitch: number;
  height: number;
  fov: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const CARD_PITCH = 0.7;
const HOUSE_FOV = 0.42;
const HOUSE_HEIGHT = 5;
const MARGIN = 1.07;
const BUILDING_SHARE = 0.75;
const FULL_TURN = Math.PI * 2;

const RADIANS = Math.PI / 180;

const HOUSE_SHARE = 0.86;

export const houseRect = (card: Rect): Rect => ({ ...card, height: card.height * HOUSE_SHARE });

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const mixScale = (from: number, to: number, share: number) => from * (to / from) ** share;

export const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export const smooth = (share: number): number => {
  const t = clamp(share, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export function houseView({ island, building }: Pick<Dollhouse, "island" | "building">, yaw: number, aspect: number, pitch = CARD_PITCH, raised = 0): View {
  const { x, z, radius, floor } = island;
  const across = building ? Math.min(building, radius * 2) : radius * 2;
  const wide = (building ? across / BUILDING_SHARE : across * MARGIN) / aspect;
  const tall = (across * Math.sin(pitch) + HOUSE_HEIGHT + raised) * MARGIN;
  return { target: [x, floor - 0.5 + raised / 2, z], yaw, pitch, height: Math.max(wide, tall), fov: HOUSE_FOV };
}

export function gameView([x, y, z]: Vec3, width: number, height: number): View {
  return {
    target: [x, y + LOOK.eye, z],
    yaw: LOOK.yaw * RADIANS,
    pitch: LOOK.pitch * RADIANS,
    height: blocksShown(width, height),
    fov: LOOK.fov * RADIANS,
  };
}

export function betweenViews(from: View, to: View, share: number): View {
  const turn = ((((to.yaw - from.yaw) % FULL_TURN) + FULL_TURN * 1.5) % FULL_TURN) - Math.PI;
  return {
    target: [0, 1, 2].map((axis) => mix(from.target[axis], to.target[axis], share)) as Vec3,
    yaw: from.yaw + turn * share,
    pitch: mix(from.pitch, to.pitch, share),
    height: mixScale(from.height, to.height, share),
    fov: mixScale(from.fov, to.fov, share),
  };
}

const QUARTER = 90;
const STAY = 52;

const turnTo = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

export function quarterFacing(yaw: number, shown: number): number {
  const degrees = yaw / RADIANS;
  if (Math.abs(turnTo(shown, degrees)) < STAY) return shown;
  return Math.floor(degrees / QUARTER) * QUARTER + LOOK.yaw;
}

export const betweenRects = (from: Rect, to: Rect, share: number): Rect => ({
  x: mix(from.x, to.x, share),
  y: mix(from.y, to.y, share),
  width: mix(from.width, to.width, share),
  height: mix(from.height, to.height, share),
});

export const distanceOf = ({ height, fov }: View): number => height / (2 * Math.tan(fov / 2));

export function eyeOf(view: View): Vec3 {
  const distance = distanceOf(view);
  const flat = Math.cos(view.pitch) * distance;
  return [
    view.target[0] + Math.sin(view.yaw) * flat,
    view.target[1] + Math.sin(view.pitch) * distance,
    view.target[2] + Math.cos(view.yaw) * flat,
  ];
}
