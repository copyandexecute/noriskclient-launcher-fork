import { type Camera, Group, Vector3 } from "three";
import { Cast, type Surroundings } from "../game/cast";
import "../game/game.css";
import type { ScreenPoint } from "../game/stage";
import type { ServerMessage } from "../protocol";

export class Visitors {
  readonly group = new Group();
  private readonly cast: Cast;
  private readonly people = new Map<number, string>();
  private readonly projected = new Vector3();
  private camera: Camera | null = null;
  private width = 1;
  private height = 1;

  constructor(labels: HTMLElement) {
    this.cast = new Cast(
      {
        scene: this.group,
        toScreen: (x, y, z, into) => this.project(x, y, z, into),
        isVisible: ({ x, y }, margin) => x > -margin && y > -margin && x < this.width + margin && y < this.height + margin,
      },
      labels,
    );
  }

  get names(): string[] {
    return [...this.people.values()];
  }

  receive(message: ServerMessage): boolean {
    const now = performance.now();
    if (message.type === "entered") {
      this.people.clear();
      message.players.forEach(({ entity, name }) => this.people.set(entity, name));
      this.cast.enter(message.players, null, now);
    } else if (message.type === "joined") {
      this.people.set(message.player.entity, message.player.name);
      this.cast.join(message.player, now);
    } else if (message.type === "left") {
      this.people.delete(message.entity);
      this.cast.leave(message.entity);
    } else if (message.type === "pose") {
      this.cast.setPose(message.entity, message.sitting, message.sneaking);
      if (message.at) this.cast.sit(message.entity, message.at, now);
    } else if (message.type === "moved") {
      for (const [entity, x, y, z, yaw] of message.players) this.cast.moved(entity, x, y, z, yaw, now);
    } else return false;
    return true;
  }

  update(seconds: number, around: Surroundings): boolean {
    return this.cast.update(around, performance.now(), seconds, false);
  }

  placeLabels(camera: Camera, width: number, height: number, around: Surroundings): void {
    Object.assign(this, { camera, width, height });
    this.cast.placeTags(performance.now(), around);
  }

  clear(): void {
    this.people.clear();
    this.cast.clear();
  }

  dispose(): void {
    this.cast.dispose();
    this.group.removeFromParent();
  }

  private project(x: number, y: number, z: number, into: ScreenPoint): void {
    if (!this.camera) return;
    this.projected.set(x, y, z).project(this.camera);
    into.x = (this.projected.x + 1) * 0.5 * this.width;
    into.y = (1 - this.projected.y) * 0.5 * this.height;
  }
}
