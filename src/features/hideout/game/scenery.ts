import * as THREE from "three";
import type { Vec3 } from "../protocol";
import type { HideoutAssets } from "../render/assets";
import { daylightAt } from "../render/daylight";
import { WorldMesh } from "../render/world-mesh";
import type { HideoutWorld } from "../world";
import { Cutaway } from "./cutaway";
import { isBuried, isHidden, lowerAllWalls, openAround, openRoom, roomInFront, type Sight, sightFrom, skylineOf, UNCUT } from "./opening";
import { enteredRoom, isInRoom, type Place, type Room } from "./room";

const TICKS_PER_SECOND = 20;
const DAY = 24000;
const REPAINT_TICKS = 100;
const CLOSE_AGAIN = 0.45;
const SHADOW_EVERY = 5;
const [BIG_ROOM, ROOM_EDGE] = [300, 12];

const DARK = new THREE.Color(0x0a0b12);
const NIGHT_SKY = new THREE.Color(0x10162e);
const DAY_SKY = new THREE.Color(0x8cc4ea);
const DUSK_SKY = new THREE.Color(0xe59a6c);

export class Scenery {
  readonly world: HideoutWorld;
  readonly mesh: WorldMesh;
  private readonly cutaway: Cutaway;
  private readonly scene: THREE.Scene;
  private readonly sky: THREE.Color;
  private readonly outside = new THREE.Color();
  private readonly seen = new WeakSet<THREE.Object3D>();
  private readonly goals: Float32Array;
  private readonly ownRoom: Float32Array;
  private sight: Sight = sightFrom(0);
  private readonly place: Place = { x: Number.NaN, y: 0, z: 0 };
  private skyline: Float32Array;
  private yaw = Number.NaN;
  private room: Room | null = null;
  private enteredAt: Place = { x: 0, y: 0, z: 0 };
  private front: Room | null = null;
  private hidden = false;
  private clearFor = 0;
  private opened = 0;
  private underground = false;
  private depth = 0;
  private cutFrames = 0;
  private painted = Number.NEGATIVE_INFINITY;
  private changed = true;
  private fresh = true;

  constructor(world: HideoutWorld, assets: HideoutAssets, scene: THREE.Scene, sky: THREE.Color) {
    this.world = world;
    this.scene = scene;
    this.sky = sky;
    this.skyline = skylineOf(world);
    this.cutaway = new Cutaway(world, assets, this.skyline, (x, y, z) => this.mesh.lampLightAt([x, y, z]));
    this.mesh = new WorldMesh(world, assets, { columnTops: this.cutaway.texture });
    this.cutaway.mesh.material = this.mesh.materials.solid;
    this.goals = new Float32Array(this.cutaway.tops.length);
    this.ownRoom = new Float32Array(this.goals.length);
    scene.add(this.mesh.group, this.cutaway.mesh);
  }

  get ready(): Promise<void> {
    return this.mesh.ready;
  }

  get isOpening(): boolean {
    return this.cutaway.isMoving;
  }

  lampLightAt(at: Vec3): number {
    return this.mesh.lampLightAt(at);
  }

  isShown(x: number, y: number, z: number): boolean {
    return y < this.cutaway.heightAt(x, z);
  }

  blocksChanged(cells: Vec3[]): void {
    this.skyline = skylineOf(this.world);
    this.cutaway.blocksChanged(this.skyline);
    this.mesh.blocksChanged(cells);
    this.room = null;
    this.place.x = Number.NaN;
    this.changed = true;
  }

  furnitureChanged(): void {
    this.mesh.furnitureChanged();
    this.changed = true;
  }

  signsChanged(): void {
    this.mesh.signsChanged();
    this.changed = true;
  }

  setTime(time: number): void {
    this.world.time = time;
    this.painted = Number.NEGATIVE_INFINITY;
  }

  update(x: number, y: number, z: number, yaw: number, seconds: number): boolean {
    const active = this.noticeSections() || this.changed;
    this.changed = false;
    this.world.time = (this.world.time + seconds * TICKS_PER_SECOND) % DAY;
    this.openView(x, y, z, yaw, seconds);
    const cutting = this.moveWalls(seconds);
    return this.paint(seconds) || cutting || active;
  }

  dispose(): void {
    this.scene.remove(this.mesh.group);
    this.cutaway.dispose();
    this.mesh.dispose();
  }

  private noticeSections(): boolean {
    let fresh = false;
    for (const section of this.mesh.group.children) {
      if (this.seen.has(section)) continue;
      this.seen.add(section);
      fresh = true;
    }
    return fresh;
  }

  private openView(x: number, y: number, z: number, yaw: number, seconds: number): void {
    const { place, room, front, hidden } = this;
    const [cx, cy, cz] = [Math.floor(x), Math.floor(y + 0.1), Math.floor(z)];
    const moved = cx !== place.x || cy !== place.y || cz !== place.z;
    const turned = yaw !== this.yaw;
    if (!moved && !turned && !(hidden && this.clearFor > 0)) return;
    if (turned) this.sight = sightFrom(yaw);
    this.yaw = yaw;
    Object.assign(place, { x: cx, y: cy, z: cz });
    if (moved) this.findRoom();
    if (turned || this.room !== room) this.openOwnRoom();
    this.checkSight({ x, y, z }, seconds);
    if (turned || this.room !== room || this.front !== front || this.hidden !== hidden || (this.hidden && moved)) this.aim({ x, y, z });
  }

  private openOwnRoom(): void {
    this.ownRoom.fill(UNCUT);
    if (this.room) openRoom(this.world, this.skyline, this.room, this.sight, this.ownRoom);
  }

  private findRoom(): void {
    const { room, place, world, enteredAt } = this;
    const leftBehind = room && room.cells.size > BIG_ROOM && Math.hypot(place.x - enteredAt.x, place.z - enteredAt.z) > ROOM_EDGE;
    if (room && !leftBehind && isInRoom(room, world.size, place)) return;
    this.room = enteredRoom(world, place);
    this.enteredAt = { ...place };
  }

  private checkSight(at: Place, seconds: number): void {
    const blocked = isHidden(this.world, at, this.sight, this.ownRoom);
    this.clearFor = blocked ? 0 : this.clearFor + seconds;
    if (blocked) {
      if (this.room) this.front = null;
      else if (!this.front || !this.hidden) this.front = roomInFront(this.world, this.skyline, at, this.sight);
      this.hidden = true;
    } else if (this.room || this.clearFor > CLOSE_AGAIN) {
      this.hidden = false;
      this.front = null;
      this.clearFor = 0;
    }
  }

  private aim(at: Place): void {
    const { world, skyline, sight, goals } = this;
    const room = this.room ?? this.front;
    goals.set(this.ownRoom);
    if (this.front) {
      openRoom(world, skyline, this.front, sight, goals);
      lowerAllWalls(world, this.front, goals);
    }
    if (this.hidden) openAround(world, at, sight, goals);
    this.underground = room !== null && isBuried(world, room);
    this.cutaway.aim(goals, this.underground, this.fresh);
    if (!this.fresh) return;
    this.fresh = false;
    this.opened = room ? 1 : 0;
    this.depth = this.underground ? 1 : 0;
    this.mesh.setUnderground(this.depth);
  }

  private moveWalls(seconds: number): boolean {
    const goal = this.room || this.front ? 1 : 0;
    const opened = approach(this.opened, goal, seconds);
    const moving = this.cutaway.move(seconds);
    if (!moving && opened === this.opened) return false;
    this.opened = opened;
    const casts = !this.cutaway.isMoving || this.cutFrames++ % SHADOW_EVERY === 0;
    this.mesh.columnTopsChanged(([x, y, z]) => this.isShown(x + 0.5, y, z + 0.5), opened, casts);
    return true;
  }

  private paint(seconds: number): boolean {
    const depth = approach(this.depth, this.underground ? 1 : 0, seconds);
    const aged = Math.abs(this.world.time - this.painted) >= REPAINT_TICKS;
    if (depth === this.depth && !aged) return false;
    this.depth = depth;
    this.mesh.setUnderground(depth);
    if (aged) {
      this.painted = this.world.time;
      this.mesh.setTime(this.world.time);
    }
    const day = 1 - daylightAt(this.world.time).darkness;
    const dusk = 1 - Math.abs(day - 0.5) * 2;
    this.outside.lerpColors(NIGHT_SKY, DAY_SKY, day).lerp(DUSK_SKY, dusk * 0.6);
    this.sky.lerpColors(this.outside, DARK, depth);
    return true;
  }
}

function approach(from: number, goal: number, seconds: number): number {
  const next = from + (goal - from) * Math.min(1, seconds * 7);
  return Math.abs(goal - next) < 0.005 ? goal : next;
}
