import type { HideoutWorld } from "../world";
import { collisionBoxes, isClimbable } from "./block-shape.ts";

export type Grid = Pick<HideoutWorld, "get" | "size" | "height">;

export interface Body {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  lag: number;
  hop: number;
}

export interface Intent {
  x: number;
  z: number;
  run: boolean;
  sneak: boolean;
}

export const STEP_SECONDS = 1 / 60;
export const WALK_SPEED = 3.9;
export const RUN_SPEED = 6;
const SNEAK_SPEED = 1.5;
const HALF_WIDTH = 0.3;
const HEIGHT = 1.75;
const STEP_HEIGHT = 1.25;
const SMALL_STEP = 0.6;
const GRAVITY = 30;
const FALL_LIMIT = 28;
const GROUND_GRIP = 16;
const AIR_GRIP = 7;
const SWIM_FACTOR = 0.5;
const WADE_FACTOR = 0.65;
const RISE_SPEED = 2.4;
const CLIMB_SPEED = 3;
const SLIDE_SPEED = 2.5;
const ALIGN_SPEED = 0.7;
const CORNER_REACH = 0.45;
const HOP_SECONDS = 0.22;
const HOP_HEIGHT = 0.3;
const LAG_DECAY = 13;
const TOUCHING = 1e-6;

const found: number[] = [];

export function createBody(x: number, y: number, z: number, yaw: number): Body {
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw, grounded: true, lag: 0, hop: 0 };
}

export function putBody(body: Body, x: number, y: number, z: number, yaw: number): void {
  Object.assign(body, { x, y, z, yaw, vx: 0, vy: 0, vz: 0, lag: 0, hop: 0, grounded: true });
}

export const shownHeight = (body: Body) =>
  body.y - body.lag + Math.sin((body.hop / HOP_SECONDS) * Math.PI) * HOP_HEIGHT;

export const yawToward = (x: number, z: number) => (Math.atan2(-x, z) * 180) / Math.PI;

function overlaps(at: number, x: number, y: number, z: number): boolean {
  return (
    x + HALF_WIDTH > found[at] + TOUCHING &&
    x - HALF_WIDTH < found[at + 3] - TOUCHING &&
    y + HEIGHT > found[at + 1] + TOUCHING &&
    y < found[at + 4] - TOUCHING &&
    z + HALF_WIDTH > found[at + 2] + TOUCHING &&
    z - HALF_WIDTH < found[at + 5] - TOUCHING
  );
}

function addOutside(grid: Grid): void {
  const far = grid.size + 64;
  found.push(-64, -64, -64, 0, grid.height + 64, far);
  found.push(grid.size, -64, -64, far, grid.height + 64, far);
  found.push(-64, -64, -64, far, grid.height + 64, 0);
  found.push(-64, -64, grid.size, far, grid.height + 64, far);
  found.push(-64, -64, -64, far, 0, far);
}

function collect(grid: Grid, x: number, y: number, z: number, reach: number, down: number, up: number): void {
  found.length = 0;
  addOutside(grid);
  const wide = HALF_WIDTH + reach;
  for (let by = Math.floor(y - down) - 1; by <= Math.floor(y + HEIGHT + up); by++) {
    for (let bz = Math.floor(z - wide); bz <= Math.floor(z + wide); bz++) {
      for (let bx = Math.floor(x - wide); bx <= Math.floor(x + wide); bx++) {
        const boxes = collisionBoxes(grid.get(bx, by, bz));
        for (const box of boxes) {
          found.push(bx + box[0], by + box[1], bz + box[2], bx + box[3], by + box[4], bz + box[5]);
        }
      }
    }
  }
}

function forget(at: number): void {
  found.splice(at, 6);
}

function forgetOverlapped(body: Body): boolean {
  let centreInside = false;
  for (let at = found.length - 6; at >= 0; at -= 6) {
    if (!overlaps(at, body.x, body.y, body.z)) continue;
    if (body.x > found[at] && body.x < found[at + 3] && body.z > found[at + 2] && body.z < found[at + 5]) {
      centreInside = true;
    }
    forget(at);
  }
  return centreInside;
}

function fits(x: number, y: number, z: number): boolean {
  for (let at = 0; at < found.length; at += 6) {
    if (overlaps(at, x, y, z)) return false;
  }
  return true;
}

function allowed(axis: 0 | 1 | 2, x: number, y: number, z: number, wish: number): number {
  const low = [x - HALF_WIDTH, y, z - HALF_WIDTH][axis];
  const high = [x + HALF_WIDTH, y + HEIGHT, z + HALF_WIDTH][axis];
  let free = wish;
  for (let at = 0; at < found.length; at += 6) {
    const besideX = axis === 0 || (x + HALF_WIDTH > found[at] + TOUCHING && x - HALF_WIDTH < found[at + 3] - TOUCHING);
    const besideY = axis === 1 || (y + HEIGHT > found[at + 1] + TOUCHING && y < found[at + 4] - TOUCHING);
    const besideZ = axis === 2 || (z + HALF_WIDTH > found[at + 2] + TOUCHING && z - HALF_WIDTH < found[at + 5] - TOUCHING);
    if (!besideX || !besideY || !besideZ) continue;
    if (wish > 0 && found[at + axis] >= high - TOUCHING) free = Math.min(free, Math.max(0, found[at + axis] - high));
    if (wish < 0 && found[at + axis + 3] <= low + TOUCHING) free = Math.max(free, Math.min(0, found[at + axis + 3] - low));
  }
  return free;
}

function riseOutOfFloor(body: Body): void {
  let top = body.y;
  for (let at = 0; at < found.length; at += 6) {
    if (overlaps(at, body.x, body.y, body.z)) top = Math.max(top, found[at + 4]);
  }
  if (top === body.y || top - body.y > STEP_HEIGHT || !fits(body.x, top, body.z)) return;
  liftTo(body, top);
}

function liftTo(body: Body, y: number): void {
  const rise = y - body.y;
  if (rise > SMALL_STEP) body.hop = HOP_SECONDS;
  body.lag += rise;
  body.y = y;
}

function walk(body: Body, dx: number, dz: number, canStep: boolean): boolean {
  const flatX = allowed(0, body.x, body.y, body.z, dx);
  const flatZ = allowed(2, body.x + flatX, body.y, body.z, dz);
  const blocked = Math.abs(flatX - dx) > TOUCHING || Math.abs(flatZ - dz) > TOUCHING;
  if (blocked && canStep && stepUp(body, dx, dz, Math.hypot(flatX, flatZ))) return true;
  body.x += flatX;
  body.z += flatZ;
  return !blocked;
}

function stepUp(body: Body, dx: number, dz: number, flatDistance: number): boolean {
  const up = allowed(1, body.x, body.y, body.z, STEP_HEIGHT);
  const x = allowed(0, body.x, body.y + up, body.z, dx);
  const z = allowed(2, body.x + x, body.y + up, body.z, dz);
  if (Math.hypot(x, z) <= flatDistance + TOUCHING) return false;
  const down = allowed(1, body.x + x, body.y + up, body.z + z, -up);
  body.x += x;
  body.z += z;
  liftTo(body, body.y + up + down);
  return true;
}

function followFloorDown(body: Body): void {
  const down = allowed(1, body.x, body.y, body.z, -SMALL_STEP);
  if (down <= -SMALL_STEP + TOUCHING) return;
  body.lag += down;
  body.y += down;
}

function slideAroundCorner(body: Body, intent: Intent, distance: number): void {
  const alongX = intent.x !== 0;
  const ahead = 0.1;
  for (let shift = 0.05; shift <= CORNER_REACH; shift += 0.05) {
    for (const side of [shift, -shift]) {
      const x = body.x + (alongX ? intent.x * ahead : side);
      const z = body.z + (alongX ? side : intent.z * ahead);
      if (!fits(x, body.y, z)) continue;
      const slide = Math.sign(side) * Math.min(distance, shift);
      if (alongX) body.z += allowed(2, body.x, body.y, body.z, slide);
      else body.x += allowed(0, body.x, body.y, body.z, slide);
      return;
    }
  }
}

function alignToLane(body: Body, intent: Intent): void {
  const alongX = intent.x !== 0;
  const at = alongX ? body.z : body.x;
  const off = Math.floor(at) + 0.5 - at;
  const pull = Math.sign(off) * Math.min(Math.abs(off), ALIGN_SPEED * STEP_SECONDS);
  if (alongX) body.z += allowed(2, body.x, body.y, body.z, pull);
  else body.x += allowed(0, body.x, body.y, body.z, pull);
}

function fluidAt(grid: Grid, body: Body, height: number): boolean {
  return grid.get(Math.floor(body.x), Math.floor(body.y + height), Math.floor(body.z)).fluid;
}

function speedOf(intent: Intent, wading: boolean, swimming: boolean): number {
  const speed = intent.sneak ? SNEAK_SPEED : intent.run ? RUN_SPEED : WALK_SPEED;
  return speed * (swimming ? SWIM_FACTOR : wading ? WADE_FACTOR : 1);
}

function verticalSpeed(body: Body, submerged: boolean, swimming: boolean, climbing: boolean, pushing: boolean): number {
  if (submerged) return RISE_SPEED;
  if (swimming) return 0;
  if (climbing && pushing) return CLIMB_SPEED;
  const falling = Math.max(-FALL_LIMIT, body.vy - GRAVITY * STEP_SECONDS);
  return climbing ? Math.max(-SLIDE_SPEED, falling) : falling;
}

function settle(body: Body): void {
  body.lag *= Math.exp(-LAG_DECAY * STEP_SECONDS);
  if (Math.abs(body.lag) < 0.002) body.lag = 0;
  body.hop = Math.max(0, body.hop - STEP_SECONDS);
}

export function stepBody(grid: Grid, body: Body, intent: Intent): void {
  const wading = fluidAt(grid, body, 0.1);
  const swimming = fluidAt(grid, body, 0.6);
  const submerged = fluidAt(grid, body, 0.95);
  const climbing = isClimbable(grid.get(Math.floor(body.x), Math.floor(body.y + 0.05), Math.floor(body.z)));
  const moving = intent.x !== 0 || intent.z !== 0;
  const speed = speedOf(intent, wading, swimming);
  const canStep = body.grounded || swimming || climbing;

  const grip = 1 - Math.exp(-(canStep ? GROUND_GRIP : AIR_GRIP) * STEP_SECONDS);
  body.vx += (intent.x * speed - body.vx) * grip;
  body.vz += (intent.z * speed - body.vz) * grip;
  if (!moving && Math.hypot(body.vx, body.vz) < 0.05) body.vx = body.vz = 0;
  if (moving) body.yaw = yawToward(intent.x, intent.z);
  settle(body);

  const dx = body.vx * STEP_SECONDS;
  const dz = body.vz * STEP_SECONDS;
  collect(grid, body.x, body.y, body.z, 1, SMALL_STEP, STEP_HEIGHT);
  riseOutOfFloor(body);
  if (forgetOverlapped(body)) {
    body.x = Math.min(grid.size - HALF_WIDTH, Math.max(HALF_WIDTH, body.x + dx));
    body.z = Math.min(grid.size - HALF_WIDTH, Math.max(HALF_WIDTH, body.z + dz));
    body.vy = 0;
    body.grounded = true;
    return;
  }

  let pushing = false;
  if (dx !== 0 || dz !== 0) {
    const free = walk(body, dx, dz, canStep);
    const straight = moving && (intent.x === 0) !== (intent.z === 0);
    pushing = !free && moving;
    if (straight && !free) slideAroundCorner(body, intent, speed * STEP_SECONDS);
    if (straight && free) alignToLane(body, intent);
  }
  if (body.grounded && !swimming && !climbing) followFloorDown(body);

  body.vy = verticalSpeed(body, submerged, swimming, climbing, pushing);
  const wish = body.vy * STEP_SECONDS;
  const fall = allowed(1, body.x, body.y, body.z, wish);
  body.y += fall;
  const stopped = Math.abs(fall - wish) > TOUCHING;
  body.grounded = stopped && wish <= 0;
  if (stopped) body.vy = 0;
}
