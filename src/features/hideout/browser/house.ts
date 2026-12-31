import { Scene } from "three";
import { isBuried, openRooms, roomsBelow, sightFrom, UNCUT } from "../game/opening";
import { OpenWorld } from "../game/open-world";
import type { Room } from "../game/room";
import type { Vec3 } from "../protocol";
import type { HideoutAssets } from "../render";
import type { HideoutWorld } from "../world";
import { type Dollhouse, dollhouseOf } from "./dollhouse";
import { quarterFacing } from "./view";

const SHADOW_SIZE = 1024;
const CELLAR = 3;

export class House {
  readonly scene = new Scene();
  readonly assets: HideoutAssets;
  world: HideoutWorld;
  dollhouse: Dollhouse;
  open: OpenWorld;
  onChange: () => void = () => {};
  private rooms: Room[] | null = null;
  private level: number;
  private quarter = Number.NaN;
  private fresh = true;
  private disposed = false;

  constructor(world: HideoutWorld, assets: HideoutAssets) {
    this.assets = assets;
    this.world = world;
    this.dollhouse = dollhouseOf(world);
    this.level = this.dollhouse.cut;
    this.open = this.build(world, this.dollhouse);
    this.scene.add(this.open.group);
  }

  async rebuild(world: HideoutWorld): Promise<void> {
    const dollhouse = dollhouseOf(world);
    const open = this.build(world, dollhouse);
    await open.ready;
    if (this.disposed) {
      open.dispose();
      return;
    }
    this.open.dispose();
    this.scene.add(open.group);
    Object.assign(this, { world, dollhouse, open, level: dollhouse.cut, fresh: true });
    this.lookAgain();
  }

  blocksChanged(cells: Vec3[]): void {
    this.open.blocksChanged(cells);
    this.lookAgain();
  }

  get raised(): number {
    return Math.max(0, this.level - this.dollhouse.cut);
  }

  cutAt(level: number): void {
    if (level === this.level) return;
    this.level = level;
    this.lookAgain();
  }

  face(yaw: number): void {
    const quarter = quarterFacing(yaw, this.quarter);
    if (quarter === this.quarter) return;
    this.quarter = quarter;
    this.aim();
  }

  dispose(): void {
    this.disposed = true;
    this.open.dispose();
  }

  private lookAgain(): void {
    this.rooms = null;
    this.quarter = Number.NaN;
    this.onChange();
  }

  private aim(): void {
    const { world, open, level, dollhouse } = this;
    const { goals, skyline } = open;
    goals.fill(UNCUT);
    const closed = level >= dollhouse.highest;
    this.rooms ??= closed ? [] : roomsBelow(world, skyline, level, dollhouse.island.floor - CELLAR);
    openRooms(world, skyline, this.rooms, sightFrom(this.quarter), goals);
    if (!closed && level !== dollhouse.cut) for (let cell = 0; cell < goals.length; cell++) goals[cell] = Math.min(goals[cell], level);
    open.aim({ opened: this.rooms.length > 0, underground: this.rooms.some((room) => isBuried(world, room)), instantly: this.fresh });
    this.fresh = false;
  }

  private build(world: HideoutWorld, { island }: Dollhouse): OpenWorld {
    return new OpenWorld(world, this.assets, { island, shadowSize: SHADOW_SIZE, onChange: () => this.onChange() });
  }
}
