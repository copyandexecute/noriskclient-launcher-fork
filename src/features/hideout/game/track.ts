export interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const DELAY = 120;
const PAUSE = 160;
const LEAP = 6;
const CAPACITY = 12;

export function turnToward(from: number, to: number, part: number): number {
  const turn = ((((to - from) % 360) + 540) % 360) - 180;
  return from + turn * part;
}

export class Track {
  private readonly samples: (Spot & { time: number })[] = [];

  constructor(spot: Spot, now: number) {
    this.jump(spot, now);
  }

  jump(spot: Spot, now: number): void {
    this.samples.length = 0;
    this.samples.push({ ...spot, time: now });
  }

  push(spot: Spot, now: number): void {
    const last = this.samples[this.samples.length - 1];
    if (Math.hypot(spot.x - last.x, spot.y - last.y, spot.z - last.z) > LEAP) return this.jump(spot, now);
    if (now - last.time > PAUSE) this.samples.push({ ...last, time: now - PAUSE / 3 });
    this.samples.push({ ...spot, time: now });
    if (this.samples.length > CAPACITY) this.samples.shift();
  }

  read(now: number, into: Spot): boolean {
    const time = now - DELAY;
    while (this.samples.length > 1 && this.samples[1].time <= time) this.samples.shift();
    const [from, to] = this.samples;
    const part = to ? Math.min(1, Math.max(0, (time - from.time) / (to.time - from.time))) : 0;
    into.x = to ? from.x + (to.x - from.x) * part : from.x;
    into.y = to ? from.y + (to.y - from.y) * part : from.y;
    into.z = to ? from.z + (to.z - from.z) * part : from.z;
    into.yaw = to ? turnToward(from.yaw, to.yaw, part) : from.yaw;
    return to !== undefined;
  }
}
