import * as THREE from "three";
import type { Vec3 } from "../protocol";
import type { HideoutAssets } from "../render/assets";
import { daylightAt } from "../render/daylight";
import type { HideoutWorld } from "../world";
import { OpenWorld } from "./open-world";
import { cellOf, isBuried, isHidden, openFor, openRooms, roomInFront, type Sight, sightFrom, UNCUT } from "./opening";
import { enteredRoom, isInRoom, type Place, type Room } from "./room";

const TICKS_PER_SECOND = 20;
const DAY = 24000;
const REPAINT_TICKS = 100;
const CLOSE_AGAIN = 0.45;
const [BIG_ROOM, ROOM_EDGE] = [300, 12];

const DARK = new THREE.Color(0x0a0b12);
const NIGHT_SKY = new THREE.Color(0x10162e);
const DAY_SKY = new THREE.Color(0x8cc4ea);
const DUSK_SKY = new THREE.Color(0xe59a6c);

export class Scenery {
  readonly world: HideoutWorld;
  private readonly open: OpenWorld;
  private readonly sky: THREE.Color;
  private readonly outside = new THREE.Color();
  private readonly seen = new WeakSet<THREE.Object3D>();
  private readonly ownRoom: Float32Array;
  private sight: Sight = sightFrom(0);
  private readonly place: Place = { x: Number.NaN, y: 0, z: 0 };
  private yaw = Number.NaN;
  private room: Room | null = null;
  private enteredAt: Place = { x: 0, y: 0, z: 0 };
  private front: Room | null = null;
  private hidden = false;
  private clearFor = 0;
  private depth = 0;
  private painted = Number.NEGATIVE_INFINITY;
  private changed = true;
  private fresh = true;

  constructor(world: HideoutWorld, assets: HideoutAssets, scene: THREE.Scene, sky: THREE.Color) {
    this.world = world;
    this.sky = sky;
    this.open = new OpenWorld(world, assets);
    this.ownRoom = new Float32Array(this.open.goals.length);
    scene.add(this.open.group);
  }

  get ready(): Promise<void> {
    return this.open.ready;
  }

  get isOpening(): boolean {
    return this.open.isOpening;
  }

  lampLightAt(at: Vec3): number {
    return this.open.lampLightAt(at);
  }

  isShown(x: number, y: number, z: number): boolean {
    return this.open.isShown(x, y, z);
  }

  isUnderRoof(x: number, y: number, z: number): boolean {
    return this.open.isUnderRoof(x, y, z);
  }

  blocksChanged(cells: Vec3[]): void {
    this.open.blocksChanged(cells);
    this.room = null;
    this.place.x = Number.NaN;
    this.changed = true;
  }

  furnitureChanged(): void {
    this.open.mesh.furnitureChanged();
    this.changed = true;
  }

  signsChanged(): void {
    this.open.mesh.signsChanged();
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
    const cutting = this.open.move(seconds);
    return this.paint() || cutting || active;
  }

  dispose(): void {
    this.open.dispose();
  }

  private noticeSections(): boolean {
    let fresh = false;
    for (const section of this.open.mesh.group.children) {
      if (this.seen.has(section)) continue;
      this.seen.add(section);
      fresh = true;
    }
    return fresh;
  }

  private openView(x: number, y: number, z: number, yaw: number, seconds: number): void {
    const { place, room, front, hidden } = this;
    const cell = cellOf({ x, y, z });
    const moved = cell.x !== place.x || cell.y !== place.y || cell.z !== place.z;
    const turned = yaw !== this.yaw;
    if (!moved && !turned && !(hidden && this.clearFor > 0)) return;
    if (turned) this.sight = sightFrom(yaw);
    this.yaw = yaw;
    Object.assign(place, cell);
    if (moved) this.findRoom();
    if (turned || this.room !== room) this.openOwnRoom();
    this.checkSight({ x, y, z }, seconds);
    if (turned || this.room !== room || this.front !== front || this.hidden !== hidden || (this.hidden && moved)) this.aim({ x, y, z });
  }

  private openOwnRoom(): void {
    this.ownRoom.fill(UNCUT);
    if (this.room) openRooms(this.world, this.open.skyline, [this.room], this.sight, this.ownRoom);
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
      else if (!this.front || !this.hidden) this.front = roomInFront(this.world, this.open.skyline, at, this.sight);
      this.hidden = true;
    } else if (this.room || this.clearFor > CLOSE_AGAIN) {
      this.hidden = false;
      this.front = null;
      this.clearFor = 0;
    }
  }

  private aim(at: Place): void {
    const { world, open, sight, room, front, hidden } = this;
    openFor(world, open.skyline, { room, front, hidden }, at, sight, open.goals);
    const shown = room ?? front;
    open.aim({ opened: shown !== null, underground: shown !== null && isBuried(world, shown), instantly: this.fresh });
    this.fresh = false;
  }

  private paint(): boolean {
    const { depth } = this.open;
    const aged = Math.abs(this.world.time - this.painted) >= REPAINT_TICKS;
    if (depth === this.depth && !aged) return false;
    this.depth = depth;
    if (aged) {
      this.painted = this.world.time;
      this.open.mesh.setTime(this.world.time);
    }
    const day = 1 - daylightAt(this.world.time).darkness;
    const dusk = 1 - Math.abs(day - 0.5) * 2;
    this.outside.lerpColors(NIGHT_SKY, DAY_SKY, day).lerp(DUSK_SKY, dusk * 0.6);
    this.sky.lerpColors(this.outside, DARK, depth);
    return true;
  }
}
