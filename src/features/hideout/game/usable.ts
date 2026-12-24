import type { FurnitureKind, Piece, Sign, Vec3 } from "../protocol";
import type { HideoutWorld } from "../world";
import { parseState } from "./block-shape.ts";

export type Usable =
  | { kind: "seat" | "radio"; at: Vec3; key: number }
  | { kind: "door" | "switch"; at: Vec3; cell: Vec3 }
  | { kind: "sign"; at: Vec3; sign: Sign };

export type FurnitureKinds = ReadonlyMap<string, FurnitureKind>;

interface Viewer {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const REACH = 1.9;
const FACING_WEIGHT = 0.7;
const FRONTS: readonly [x: number, z: number][] = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
];

function turned(piece: Piece, [x, y, z]: Vec3): Vec3 {
  const [frontX, frontZ] = FRONTS[piece.turn % 4];
  const [rightX, rightZ] = FRONTS[(piece.turn + 1) % 4];
  return [
    piece.at[0] + 0.5 + x * rightX - z * frontX,
    piece.at[1] + y,
    piece.at[2] + 0.5 + x * rightZ - z * frontZ,
  ];
}

export const seatsOf = (piece: Piece, kind: FurnitureKind): Vec3[] => kind.seats.map((seat) => turned(piece, seat));

export function pieceWithSeat(world: HideoutWorld, kinds: FurnitureKinds, [x, y, z]: Vec3): Piece | null {
  for (const piece of world.furniture.values()) {
    const kind = kinds.get(piece.kind);
    if (kind && seatsOf(piece, kind).some((seat) => Math.hypot(seat[0] - x, seat[1] - y, seat[2] - z) < 0.3)) return piece;
  }
  return null;
}

function blockUse(state: string): "door" | "switch" | null {
  const { name } = parseState(state);
  if (name.startsWith("iron_")) return null;
  if (name.endsWith("_door") || name.endsWith("_trapdoor") || name.endsWith("_fence_gate")) return "door";
  return name === "lever" || name.endsWith("_button") ? "switch" : null;
}

const uses = new Map<string, "door" | "switch" | null>();

function rememberedUse(state: string): "door" | "switch" | null {
  let use = uses.get(state);
  if (use === undefined) uses.set(state, (use = blockUse(state)));
  return use;
}

function distance(viewer: Viewer, [x, y, z]: Vec3): number {
  const [dx, dy, dz] = [x - viewer.x, y - viewer.y, z - viewer.z];
  const flat = Math.hypot(dx, dz);
  if (flat > REACH || dy < -1.5 || dy > 2.5) return Infinity;
  const angle = (viewer.yaw * Math.PI) / 180;
  const ahead = flat > 0.1 ? (dx * -Math.sin(angle) + dz * Math.cos(angle)) / flat : 1;
  return flat - ahead * FACING_WEIGHT + Math.abs(dy) * 0.1;
}

function* furnitureNear(world: HideoutWorld, kinds: FurnitureKinds): Generator<Usable> {
  for (const piece of world.furniture.values()) {
    const kind = kinds.get(piece.kind);
    if (!kind) continue;
    if (kind.action === "radio") yield { kind: "radio", key: piece.key, at: turned(piece, [0, 0, 0]) };
    else if (kind.action === "none") for (const at of seatsOf(piece, kind)) yield { kind: "seat", key: piece.key, at };
  }
}

function* signsNear(world: HideoutWorld): Generator<Usable> {
  for (const sign of world.signs.values()) {
    if (sign.front.some(Boolean) || sign.back.some(Boolean)) yield { kind: "sign", sign, at: center(sign.at) };
  }
}

const center = ([x, y, z]: Vec3): Vec3 => [x + 0.5, y, z + 0.5];

function* blocksNear(world: HideoutWorld, viewer: Viewer): Generator<Usable> {
  const [vx, vy, vz] = [Math.floor(viewer.x), Math.floor(viewer.y), Math.floor(viewer.z)];
  for (let y = vy - 1; y <= vy + 2; y++) {
    for (let z = vz - 2; z <= vz + 2; z++) {
      for (let x = vx - 2; x <= vx + 2; x++) {
        const kind = rememberedUse(world.get(x, y, z).state);
        if (kind) yield { kind, cell: [x, y, z], at: center([x, y, z]) };
      }
    }
  }
}

export function findUsable(world: HideoutWorld, kinds: FurnitureKinds, viewer: Viewer): Usable | null {
  let best: Usable | null = null;
  let bestDistance = Infinity;
  for (const candidates of [furnitureNear(world, kinds), signsNear(world), blocksNear(world, viewer)]) {
    for (const candidate of candidates) {
      const far = distance(viewer, candidate.at);
      if (far >= bestDistance) continue;
      best = candidate;
      bestDistance = far;
    }
  }
  return best;
}

export function sameUsable(a: Usable | null, b: Usable | null): boolean {
  if (a === b) return true;
  return !!a && !!b && a.kind === b.kind && a.at.every((value, axis) => value === b.at[axis]);
}

export const signPages = (sign: Sign): string[] =>
  [sign.front, sign.back].map((lines) => lines.map((line) => line.trim()).filter(Boolean).join("\n")).filter(Boolean);
