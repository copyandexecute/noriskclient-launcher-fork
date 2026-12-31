import type { Group } from "three";
import type { Vec3 } from "../protocol";
import type { HideoutAssets } from "../render/assets";
import { type Island, isOnIsland } from "../render/meshing/island";
import { WorldMesh } from "../render/world-mesh";
import type { HideoutWorld } from "../world";
import { Cutaway } from "./cutaway";
import { skylineOf } from "./opening";
import { ceilingAbove, isInside } from "./room";

interface OpenWorldLook {
  island?: Island;
  shadowSize?: number;
  onChange?(): void;
}

export interface Aim {
  opened: boolean;
  underground: boolean;
  instantly: boolean;
}

const SHADOW_EVERY = 5;

export class OpenWorld {
  readonly world: HideoutWorld;
  readonly mesh: WorldMesh;
  readonly goals: Float32Array;
  skyline: Float32Array;
  depth = 0;
  private readonly cutaway: Cutaway;
  private readonly island: Island | null;
  private opened = 0;
  private wanted: Aim = { opened: false, underground: false, instantly: false };
  private cutFrames = 0;

  constructor(world: HideoutWorld, assets: HideoutAssets, { island, shadowSize, onChange }: OpenWorldLook = {}) {
    this.world = world;
    this.island = island ?? null;
    this.skyline = this.findSkyline();
    this.cutaway = new Cutaway(world, assets, this.skyline, (x, y, z) => this.mesh.lampLightAt([x, y, z]));
    this.mesh = new WorldMesh(world, assets, { columnTops: this.cutaway.texture, island, shadowSize, onChange });
    this.cutaway.mesh.material = this.mesh.materials.solid;
    this.goals = new Float32Array(this.skyline.length);
    this.group.add(this.cutaway.mesh);
  }

  get group(): Group {
    return this.mesh.group;
  }

  get ready(): Promise<void> {
    return this.mesh.ready;
  }

  get isOpening(): boolean {
    return this.cutaway.isMoving;
  }

  isShown(x: number, y: number, z: number): boolean {
    return y < this.cutaway.heightAt(x, z);
  }

  isUnderRoof(x: number, y: number, z: number): boolean {
    const [cx, cy, cz] = [Math.floor(x), Math.floor(y + 0.1), Math.floor(z)];
    if (!isInside(this.world, cx, cy, cz)) return false;
    return [-1, 0, 1].every((dx) => [-1, 0, 1].every((dz) => this.isShown(cx + dx, ceilingAbove(this.world, cx + dx, cy + 1, cz + dz)!, cz + dz)));
  }

  lampLightAt(at: Vec3): number {
    return this.mesh.lampLightAt(at);
  }

  aim(wanted: Aim): void {
    this.wanted = wanted;
    this.cutaway.aim(this.goals, wanted.underground, wanted.instantly);
    if (!wanted.instantly) return;
    this.opened = wanted.opened ? 1 : 0;
    this.darken(wanted.underground ? 1 : 0);
  }

  startFrom(other: OpenWorld): void {
    this.cutaway.tops.set(other.cutaway.tops);
    this.opened = other.opened;
    this.darken(other.depth);
  }

  move(seconds: number): boolean {
    const depth = approach(this.depth, this.wanted.underground ? 1 : 0, seconds);
    const darkening = depth !== this.depth;
    if (darkening) this.darken(depth);
    const opened = approach(this.opened, this.wanted.opened ? 1 : 0, seconds);
    const cutting = this.cutaway.move(seconds);
    if (!cutting && opened === this.opened) return darkening;
    this.opened = opened;
    const casts = !this.isOpening || this.cutFrames++ % SHADOW_EVERY === 0;
    this.mesh.columnTopsChanged(([x, y, z]) => this.isShown(x + 0.5, y, z + 0.5), opened, casts);
    return true;
  }

  blocksChanged(cells: Vec3[]): void {
    this.skyline = this.findSkyline();
    this.cutaway.blocksChanged(this.skyline);
    this.mesh.blocksChanged(cells);
  }

  dispose(): void {
    this.cutaway.dispose();
    this.mesh.dispose();
  }

  private darken(depth: number): void {
    this.depth = depth;
    this.mesh.setUnderground(depth);
  }

  private findSkyline(): Float32Array {
    const { world, island } = this;
    const skyline = skylineOf(world);
    if (!island) return skyline;
    return skyline.map((top, cell) => (isOnIsland(island, cell % world.size, top, Math.floor(cell / world.size)) ? top : 0));
  }
}

function approach(from: number, goal: number, seconds: number): number {
  const next = from + (goal - from) * Math.min(1, seconds * 7);
  return Math.abs(goal - next) < 0.005 ? goal : next;
}
