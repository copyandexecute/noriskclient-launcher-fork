import * as THREE from "three";
import type { Vec3 } from "../protocol";
import type { HideoutAssets } from "../render/assets";
import { daylightAt } from "../render/daylight";
import { WorldMesh } from "../render/world-mesh";
import type { HideoutWorld } from "../world";
import { heightInView, isIndoors } from "./roof";
import { WallTops } from "./wall-tops";

const WALLS_SHOWN = 2;
const OPEN_ABOVE = 12;
const CUT_SPEED = 9;
const REOPEN_SECONDS = 0.5;
const TICKS_PER_SECOND = 20;
const DAY = 24000;
const REPAINT_TICKS = 100;
const TOPS_LIGHT = 0.6;

const DARK = new THREE.Color(0x07080d);
const NIGHT_SKY = new THREE.Color(0x10162e);
const DAY_SKY = new THREE.Color(0x8cc4ea);
const DUSK_SKY = new THREE.Color(0xe59a6c);
const NIGHT_LIGHT = new THREE.Color(0x707ca8);
const DAY_LIGHT = new THREE.Color(0xffffff);
const ROOM_LIGHT = new THREE.Color(0xd8ccc0);

export class Scenery {
  readonly world: HideoutWorld;
  readonly light = new THREE.Color(1, 1, 1);
  readonly mesh: WorldMesh;
  private readonly tops: WallTops;
  private readonly topLight = new THREE.Color();
  private readonly scene: THREE.Scene;
  private readonly sky: THREE.Color;
  private readonly outside = new THREE.Color();
  private readonly brightness = new THREE.Color();
  private readonly seen = new WeakSet<THREE.Object3D>();
  private indoors = false;
  private lid: number | null = null;
  private walls: number | null = null;
  private clearFor = 0;
  private inside = 0;
  private painted = Number.NEGATIVE_INFINITY;
  private changed = true;

  constructor(world: HideoutWorld, assets: HideoutAssets, scene: THREE.Scene, sky: THREE.Color) {
    this.world = world;
    this.scene = scene;
    this.sky = sky;
    this.mesh = new WorldMesh(world, assets);
    this.tops = new WallTops(world, assets, this.topLight);
    scene.add(this.mesh.group, this.tops.mesh);
  }

  get ready(): Promise<void> {
    return this.mesh.ready;
  }

  get cut(): number | null {
    return this.lid;
  }

  blocksChanged(cells: Vec3[]): void {
    this.mesh.blocksChanged(cells);
    this.tops.blocksChanged();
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

  update(x: number, floor: number, z: number, seconds: number): boolean {
    const active = this.noticeSections() || this.changed;
    this.changed = false;
    this.world.time = (this.world.time + seconds * TICKS_PER_SECOND) % DAY;
    this.indoors = isIndoors(this.world, x, floor, z, this.indoors);
    const lidMoved = this.moveLid(floor, this.wallsShown(x, floor, z, seconds), seconds);
    return this.paint(seconds) || lidMoved || active;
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

  private wallsShown(x: number, floor: number, z: number, seconds: number): number | null {
    const height = this.indoors ? WALLS_SHOWN : heightInView(this.world, x, floor, z);
    this.clearFor = height === null ? this.clearFor + seconds : 0;
    if (height !== null) this.walls = Math.max(WALLS_SHOWN, Math.floor(height));
    else if (this.clearFor > REOPEN_SECONDS) this.walls = null;
    return this.walls;
  }

  private moveLid(floor: number, walls: number | null, seconds: number): boolean {
    if (walls === null && this.lid === null) return false;
    const base = Math.round(floor);
    const goal = base + (walls ?? OPEN_ABOVE);
    const from = this.lid ?? base + OPEN_ABOVE;
    const step = Math.min(Math.abs(goal - from), Math.max(1, Math.abs(goal - from)) * CUT_SPEED * seconds);
    const next = from + Math.sign(goal - from) * step;
    const opened = walls === null && next >= goal;
    if (next === this.lid && !opened) return false;
    this.lid = opened ? null : next;
    this.mesh.setCutHeight(this.lid);
    this.tops.cutAt(this.lid);
    return true;
  }

  private paint(seconds: number): boolean {
    const goal = this.indoors ? 1 : 0;
    const inside = this.inside + (goal - this.inside) * Math.min(1, seconds * 7);
    const settled = Math.abs(goal - inside) < 0.005 ? goal : inside;
    const fading = settled !== this.inside;
    const aged = Math.abs(this.world.time - this.painted) >= REPAINT_TICKS;
    if (!fading && !aged) return false;
    this.inside = settled;
    if (aged) {
      this.painted = this.world.time;
      this.mesh.setTime(this.world.time);
    }
    const day = 1 - daylightAt(this.world.time).darkness;
    const dusk = 1 - Math.abs(day - 0.5) * 2;
    this.outside.lerpColors(NIGHT_SKY, DAY_SKY, day).lerp(DUSK_SKY, dusk * 0.6);
    this.sky.lerpColors(this.outside, DARK, this.inside);
    this.brightness.lerpColors(NIGHT_LIGHT, DAY_LIGHT, day);
    this.light.lerpColors(this.brightness, ROOM_LIGHT, this.inside * 0.6);
    this.topLight.copy(this.light).multiplyScalar(TOPS_LIGHT);
    return true;
  }

  dispose(): void {
    this.scene.remove(this.mesh.group);
    this.tops.dispose();
    this.mesh.dispose();
  }
}
