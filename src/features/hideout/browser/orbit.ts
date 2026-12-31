import { CARD_PITCH, clamp } from "./view.ts";

const TURN_PER_PIXEL = 0.0075;
const TILT_PER_PIXEL = 0.005;
const [LOWEST, HIGHEST] = [0.22, 1.45];
const [NEAREST, FARTHEST] = [0.28, 1.35];
const CLOSE_UP = 0.82;
const FRICTION = 4.5;
const FOLLOW = 12;
const IDLE_SPIN = 0.09;
const STILL = 0.0004;

interface Finger {
  x: number;
  y: number;
}

export class Orbit {
  yaw: number;
  pitch = CARD_PITCH;
  zoom = CLOSE_UP;
  private wantedZoom = CLOSE_UP;
  private wantedPitch = CARD_PITCH;
  private speed: number;
  private spinning: boolean;
  private readonly fingers = new Map<number, Finger>();

  constructor(yaw: number, spinning: boolean) {
    this.yaw = yaw;
    this.spinning = spinning;
    this.speed = 0;
  }

  press(finger: number, x: number, y: number): void {
    this.fingers.set(finger, { x, y });
    this.spinning = false;
    this.speed = 0;
  }

  drag(finger: number, x: number, y: number, seconds: number): boolean {
    const from = this.fingers.get(finger);
    if (!from) return false;
    const before = this.spread();
    const [dx, dy] = [x - from.x, y - from.y];
    this.fingers.set(finger, { x, y });
    if (before > 0) {
      this.zoomBy(before / Math.max(1, this.spread()));
      return true;
    }
    const turn = -dx * TURN_PER_PIXEL;
    this.yaw += turn;
    this.wantedPitch = clamp(this.wantedPitch + dy * TILT_PER_PIXEL, LOWEST, HIGHEST);
    this.pitch = this.wantedPitch;
    this.speed += (turn / Math.max(seconds, 0.004) - this.speed) * 0.4;
    return true;
  }

  release(finger: number): void {
    this.fingers.delete(finger);
  }

  zoomBy(factor: number): void {
    this.wantedZoom = clamp(this.wantedZoom * factor, NEAREST, FARTHEST);
  }

  turnBy(yaw: number, pitch: number): void {
    this.spinning = false;
    this.speed = clamp(this.speed + yaw, -4, 4);
    this.wantedPitch = clamp(this.wantedPitch + pitch, LOWEST, HIGHEST);
  }

  update(seconds: number): boolean {
    const share = 1 - Math.exp(-seconds * FOLLOW);
    const zooming = this.wantedZoom - this.zoom;
    const tilting = this.wantedPitch - this.pitch;
    this.zoom += zooming * share;
    this.pitch += tilting * share;
    if (this.fingers.size === 0) {
      const goal = this.spinning ? IDLE_SPIN : 0;
      this.speed = goal + (this.speed - goal) * Math.exp(-seconds * FRICTION);
      this.yaw += this.speed * seconds;
    }
    const rolling = this.fingers.size === 0 && Math.abs(this.speed) > STILL * 10;
    return rolling || Math.abs(zooming) > STILL || Math.abs(tilting) > STILL;
  }

  private spread(): number {
    if (this.fingers.size < 2) return 0;
    const [a, b] = this.fingers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
}
