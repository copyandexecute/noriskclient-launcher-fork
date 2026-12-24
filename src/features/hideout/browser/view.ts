import type { Vec3 } from "../protocol.ts";
import type { Island } from "../render/meshing/island.ts";

export interface View {
  target: Vec3;
  yaw: number;
  pitch: number;
  height: number;
  fov: number;
  stretch: number;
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
const FULL_TURN = Math.PI * 2;

const GAME_TILT = Math.PI / 4;
const GAME_FOV = 0.01;
const GAME_EYE = 0.9;
const GAME_TILE = 32;
const [SMALLEST_BLOCK, LARGEST_BLOCK, BLOCKS_SHOWN] = [36, 72, 8.5];

const HOUSE_SHARE = 0.86;

export const houseRect = (card: Rect): Rect => ({ ...card, height: card.height * HOUSE_SHARE });

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const mixScale = (from: number, to: number, share: number) => from * (to / from) ** share;

export const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export const smooth = (share: number): number => {
  const t = clamp(share, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export function houseView({ x, z, radius, floor }: Island, yaw: number, aspect: number, pitch = CARD_PITCH): View {
  const wide = (radius * 2 * MARGIN) / aspect;
  const tall = (radius * Math.sin(pitch) * 2 + HOUSE_HEIGHT) * MARGIN;
  return { target: [x, floor - 0.5, z], yaw, pitch, height: Math.max(wide, tall), fov: HOUSE_FOV, stretch: 1 };
}

export function gameView(at: Vec3, screenHeight: number, screenWidth: number, ratio: number): View {
  const wanted = clamp(Math.min(screenWidth, screenHeight) / BLOCKS_SHOWN, SMALLEST_BLOCK, LARGEST_BLOCK);
  const block = (GAME_TILE * Math.max(1, Math.round((wanted * ratio) / GAME_TILE))) / ratio;
  const target: Vec3 = [at[0], at[1] + GAME_EYE, at[2]];
  return { target, yaw: 0, pitch: GAME_TILT, height: (screenHeight / block) * Math.SQRT1_2, fov: GAME_FOV, stretch: Math.SQRT2 };
}

export function betweenViews(from: View, to: View, share: number): View {
  const turn = ((((to.yaw - from.yaw) % FULL_TURN) + FULL_TURN * 1.5) % FULL_TURN) - Math.PI;
  return {
    target: [0, 1, 2].map((axis) => mix(from.target[axis], to.target[axis], share)) as Vec3,
    yaw: from.yaw + turn * share,
    pitch: mix(from.pitch, to.pitch, share),
    height: mixScale(from.height, to.height, share),
    fov: mixScale(from.fov, to.fov, share),
    stretch: mix(from.stretch, to.stretch, share),
  };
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
