import { PerspectiveCamera } from "three";
import { getHideoutServer } from "../../../services/hideout-service";
import type { LiveHideout } from "../connection";
import type { HideoutListing } from "../protocol";
import type { Surroundings } from "../game/cast";
import { LOOK } from "../game/look";
import { ceilingToOpen } from "../game/opening";
import type { WorldMesh } from "../render";
import type { HideoutWorld } from "../world";
import { placeCamera } from "./camera";
import type { House } from "./house";
import { followHouse } from "./live-house";
import { Orbit } from "./orbit";
import { sharpness, type Studio } from "./studio";
import { betweenRects, betweenViews, clamp, gameView, houseView, type Rect, smooth, type View } from "./view";
import { Visitors } from "./visitors";

export interface StageHooks {
  onReady(cut: { value: number; lowest: number; highest: number }): void;
  onVisitors(names: string[]): void;
  onRefused(): void;
  onClosed(): void;
  onArrived(world: HideoutWorld): void;
}

export interface StageSetup {
  studio: Studio;
  host: HTMLElement;
  labels: HTMLElement;
  listing: HideoutListing;
  cardYaw: number;
  cardRect(): Rect;
  insets: { top: number; bottom: number };
  calm: boolean;
}

interface Flight {
  mesh: WorldMesh;
  from: View;
  rect: Rect;
  cut: number;
  goal: number | null;
  done: number;
  landed: boolean;
}

const OPEN_SECONDS = 0.75;
const FLIGHT_SECONDS = 1.7;
const CUT_FOLLOW = 14;
const REVEALED = 90;
const LONGEST_FRAME = 0.05;

function spawnOf({ spawn }: HideoutWorld) {
  const [x, y, z] = spawn.at;
  return { x, y, z };
}

export class HouseStage {
  private readonly setup: StageSetup;
  private readonly hooks: StageHooks;
  private readonly camera = new PerspectiveCamera();
  private readonly orbit: Orbit;
  private readonly visitors: Visitors;
  private readonly sizeObserver: ResizeObserver;
  private house: House | null = null;
  private live: LiveHideout | null = null;
  private flight: Flight | null = null;
  private width = 1;
  private height = 1;
  private opened = 0;
  private closing = false;
  private cut = 0;
  private wantedCut = 0;
  private frame = 0;
  private lastFrame = 0;
  private lastDrag = 0;
  private dirty = true;
  private awake = true;
  private disposed = false;

  constructor(setup: StageSetup, hooks: StageHooks) {
    this.setup = setup;
    this.hooks = hooks;
    this.orbit = new Orbit(setup.cardYaw, !setup.calm);
    this.visitors = new Visitors(setup.labels);
    this.sizeObserver = new ResizeObserver(() => this.measure());
    setup.studio.takeStage(setup.listing, (house) => this.show(house));
  }

  setAwake(awake: boolean): void {
    this.awake = awake;
    this.lastFrame = 0;
    this.changed();
  }

  setCut(cut: number): void {
    this.wantedCut = cut;
    this.changed();
  }

  press(finger: number, x: number, y: number, at: number): void {
    this.lastDrag = at;
    this.orbit.press(finger, x, y);
  }

  drag(finger: number, x: number, y: number, at: number): void {
    if (this.orbit.drag(finger, x, y, (at - this.lastDrag) / 1000)) this.changed();
    this.lastDrag = at;
  }

  release(finger: number): void {
    this.orbit.release(finger);
    this.changed();
  }

  zoomBy(factor: number): void {
    this.orbit.zoomBy(factor);
    this.changed();
  }

  turnBy(yaw: number, pitch: number): void {
    this.orbit.turnBy(yaw, pitch);
    this.changed();
  }

  close(): void {
    if (this.flight) return;
    if (!this.house || this.setup.calm || this.setup.cardRect().width === 0) {
      this.hooks.onClosed();
      return;
    }
    this.closing = true;
    this.wantedCut = this.house.dollhouse.cut;
    this.changed();
  }

  async enter(): Promise<void> {
    const { house } = this;
    if (!house || this.flight || this.closing) return;
    if (this.setup.calm) {
      this.hooks.onArrived(house.world);
      return;
    }
    const mesh = house.wholeWorld(this.cut);
    const { island } = house.dollhouse;
    mesh.setReveal([island.x, 0, island.z], island.radius);
    await mesh.ready;
    if (this.disposed) {
      mesh.dispose();
      return;
    }
    house.mesh.group.visible = false;
    house.scene.add(mesh.group);
    const goal = ceilingToOpen(house.world, spawnOf(house.world), LOOK.yaw);
    this.flight = { mesh, from: this.view(), rect: this.rect(), cut: this.cut, goal, done: 0, landed: false };
    this.changed();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.sizeObserver.disconnect();
    this.live?.close();
    this.visitors.dispose();
    this.flight?.mesh.dispose();
    if (this.house) {
      this.house.onChange = () => {};
      this.house.mesh.group.visible = true;
      this.house.mesh.setCutHeight(this.house.dollhouse.cut);
    }
    this.setup.studio.leaveStage();
  }

  private async follow(house: House): Promise<void> {
    const server = await getHideoutServer();
    if (this.disposed) return;
    this.live = followHouse(server, house, this.visitors, {
      onChange: () => {
        this.hooks.onVisitors(this.visitors.names);
        this.changed();
      },
      onRefused: () => this.hooks.onRefused(),
    });
  }

  private show(house: House): void {
    if (this.disposed || this.house) return;
    this.house = house;
    this.cut = this.wantedCut = house.dollhouse.cut;
    house.onChange = () => this.changed();
    house.scene.add(this.visitors.group);
    this.opened = this.setup.calm ? 1 : 0;
    this.measure();
    this.setup.host.append(this.setup.studio.renderer.domElement);
    this.sizeObserver.observe(this.setup.host);
    void this.follow(house);
    const { lowest, highest } = house.dollhouse;
    this.draw(0);
    this.hooks.onReady({ value: this.cut, lowest, highest });
    this.changed();
  }

  private measure(): void {
    const { host, studio } = this.setup;
    this.width = host.clientWidth || 1;
    this.height = host.clientHeight || 1;
    studio.renderer.setPixelRatio(sharpness());
    studio.renderer.setSize(this.width, this.height);
    if (this.house) this.draw(0);
    this.changed();
  }

  private changed(): void {
    this.dirty = true;
    if (this.frame === 0 && this.house && this.awake && !this.disposed) {
      this.frame = requestAnimationFrame((now) => this.tick(now));
    }
  }

  private tick(now: number): void {
    this.frame = 0;
    const seconds = this.lastFrame ? Math.min(LONGEST_FRAME, (now - this.lastFrame) / 1000) : 1 / 60;
    this.lastFrame = now;
    const { dirty } = this;
    this.dirty = false;
    const moving = this.advance(seconds);
    if (moving || dirty) this.draw(seconds);
    if (this.closing && this.opened === 0) this.hooks.onClosed();
    else if (this.flight?.done === 1 && !this.flight.landed) this.arrive();
    else if (moving || this.dirty) this.changed();
    else this.lastFrame = 0;
  }

  private advance(seconds: number): boolean {
    if (this.flight?.landed) return false;
    if (this.flight) {
      this.flight.done = Math.min(1, this.flight.done + seconds / FLIGHT_SECONDS);
      return true;
    }
    const opened = clamp(this.opened + ((this.closing ? -1 : 1) * seconds) / OPEN_SECONDS, 0, 1);
    const opening = opened !== this.opened;
    this.opened = opened;
    const orbiting = this.orbit.update(seconds);
    return this.moveCut(seconds) || orbiting || opening;
  }

  private moveCut(seconds: number): boolean {
    if (this.cut === this.wantedCut) return false;
    const next = this.cut + (this.wantedCut - this.cut) * (1 - Math.exp(-seconds * CUT_FOLLOW));
    this.cut = Math.abs(next - this.wantedCut) < 0.01 ? this.wantedCut : next;
    this.house!.mesh.setCutHeight(this.cut);
    return true;
  }

  private draw(seconds: number): void {
    const { house, flight, camera, width, height } = this;
    if (!house) return;
    if (flight) this.fly(house, flight);
    else placeCamera(camera, this.view(), this.rect(), width, height);
    if (this.visitors.update(seconds, this.surroundings(house, flight))) this.changed();
    this.setup.studio.renderer.render(house.scene, camera);
    this.visitors.placeLabels(camera, width, height);
    this.setup.labels.style.opacity = flight ? String(clamp(1 - flight.done * 3, 0, 1)) : String(smooth(this.opened * 2 - 1));
  }

  private surroundings({ world, mesh }: House, flight: Flight | null): Surroundings {
    return {
      world,
      lampLightAt: (at) => (flight?.mesh ?? mesh).lampLightAt(at),
      isShown: (_x, y) => flight !== null || y < this.cut - 0.5,
    };
  }

  private fly(house: House, flight: Flight): void {
    const { width, height } = this;
    const share = smooth(flight.done);
    const { island } = house.dollhouse;
    const { spawn } = house.world;
    const sky = flight.cut + (house.world.height - flight.cut) * share ** 3;
    flight.mesh.setCutHeight(flight.goal === null ? sky : flight.cut + (flight.goal - flight.cut) * share);
    if (!flight.landed) flight.mesh.setReveal([island.x, 0, island.z], island.radius + REVEALED * share ** 1.5);
    const to = gameView(spawn.at, width, height);
    placeCamera(this.camera, betweenViews(flight.from, to, share), betweenRects(flight.rect, this.whole(), share), width, height);
  }

  private arrive(): void {
    const { house, flight } = this;
    if (!house || !flight) return;
    flight.landed = true;
    flight.mesh.setReveal(house.world.spawn.at, null);
    this.changed();
    this.hooks.onArrived(house.world);
  }

  private view(): View {
    const { island } = this.house!.dollhouse;
    const { width, height } = this.stageRect();
    const open = houseView(island, this.orbit.yaw, width / height, this.orbit.pitch);
    open.height *= this.orbit.zoom;
    if (this.opened === 1) return open;
    const card = this.setup.cardRect();
    return betweenViews(houseView(island, this.setup.cardYaw, card.width / card.height), open, smooth(this.opened));
  }

  private rect(): Rect {
    return this.opened === 1 ? this.stageRect() : betweenRects(this.setup.cardRect(), this.stageRect(), smooth(this.opened));
  }

  private stageRect(): Rect {
    const { top, bottom } = this.setup.insets;
    return { x: 0, y: top, width: this.width, height: Math.max(1, this.height - top - bottom) };
  }

  private whole(): Rect {
    return { x: 0, y: 0, width: this.width, height: this.height };
  }
}
