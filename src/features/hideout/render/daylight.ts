import type { Vec3 } from "../protocol.ts";

export interface Daylight {
  direction: Vec3;
  sun: Vec3;
  sky: Vec3;
  fill: Vec3;
  darkness: number;
}

const DAY = 24000;
const NIGHT_FROM = 13200;
const NIGHT_TO = 22800;

type Mood = Omit<Daylight, "direction">;

const NOON: Mood = { sun: [0.88, 0.78, 0.62], sky: [0.42, 0.49, 0.62], fill: [0.15, 0.15, 0.17], darkness: 0 };
const EVENING: Mood = { sun: [1.2, 0.62, 0.3], sky: [0.44, 0.38, 0.54], fill: [0.17, 0.15, 0.19], darkness: 0.35 };
const NIGHT: Mood = { sun: [0.18, 0.27, 0.46], sky: [0.09, 0.13, 0.27], fill: [0.07, 0.08, 0.14], darkness: 1 };

const MOMENTS: (Mood & { time: number })[] = [
  { time: 0, ...EVENING },
  { time: 2000, ...NOON },
  { time: 9500, ...NOON },
  { time: 12000, ...EVENING },
  { time: 13800, ...NIGHT },
  { time: 22300, ...NIGHT },
  { time: DAY, ...EVENING },
];

const between = (from: Vec3, to: Vec3, share: number): Vec3 => [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * share) as Vec3;

function normalized([x, y, z]: Vec3): Vec3 {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

function lightDirection(time: number): Vec3 {
  if (time > NIGHT_FROM && time < NIGHT_TO) return normalized([-0.45, 0.8, 0.5]);
  const angle = Math.max(0.12, Math.min(Math.PI - 0.12, (time / 12000) * Math.PI));
  return normalized([Math.cos(angle) * 0.8 + 0.3, 0.3 + Math.sin(angle) * 0.75, 0.55]);
}

export function daylightAt(ticks: number): Daylight {
  const time = ((ticks % DAY) + DAY) % DAY;
  const next = MOMENTS.findIndex((moment) => moment.time > time);
  const [from, to] = [MOMENTS[next - 1], MOMENTS[next]];
  const share = (time - from.time) / (to.time - from.time);
  return {
    direction: lightDirection(time),
    sun: between(from.sun, to.sun, share),
    sky: between(from.sky, to.sky, share),
    fill: between(from.fill, to.fill, share),
    darkness: from.darkness + (to.darkness - from.darkness) * share,
  };
}
