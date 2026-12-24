import { type Camera, Group, Vector3 } from "three";
import type { LivePlayer, ServerMessage, Vec3 } from "../protocol";
import type { WorldMesh } from "../render";
import { Figure } from "./figures";

const HEAD = 2.25;

export class Visitors {
  readonly group = new Group();
  private readonly labels: HTMLElement;
  private readonly people = new Map<number, { figure: Figure; label: HTMLElement }>();
  private readonly spot = new Vector3();

  constructor(labels: HTMLElement) {
    this.labels = labels;
  }

  get names(): string[] {
    return [...this.people.values()].map(({ figure }) => figure.name);
  }

  receive(message: ServerMessage): boolean {
    if (message.type === "entered") {
      this.clear();
      message.players.forEach((player) => this.add(player));
    } else if (message.type === "joined") this.add(message.player);
    else if (message.type === "left") this.remove(message.entity);
    else if (message.type === "pose") this.people.get(message.entity)?.figure.pose(message.sitting, message.sneaking);
    else if (message.type === "moved") {
      for (const [entity, x, y, z, yaw] of message.players) this.people.get(entity)?.figure.moveTo([x, y, z], yaw);
    } else return false;
    return true;
  }

  update(seconds: number, light: WorldMesh | null, cut: number | null): boolean {
    let moving = false;
    for (const { figure } of this.people.values()) {
      const at = figure.group.position.toArray() as Vec3;
      figure.group.visible = cut === null || at[1] < cut - 0.5;
      moving = figure.update(seconds, light?.lampLightAt(at) ?? 0.4) || moving;
    }
    return moving;
  }

  placeLabels(camera: Camera, width: number, height: number): void {
    for (const { figure, label } of this.people.values()) {
      this.spot.copy(figure.group.position);
      this.spot.y += HEAD;
      this.spot.project(camera);
      const [x, y] = [(this.spot.x + 1) * 0.5 * width, (1 - this.spot.y) * 0.5 * height];
      label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      label.style.visibility = figure.group.visible ? "visible" : "hidden";
    }
  }

  clear(): void {
    for (const entity of [...this.people.keys()]) this.remove(entity);
  }

  private add(player: LivePlayer): void {
    this.remove(player.entity);
    const figure = new Figure(player);
    const label = document.createElement("span");
    label.textContent = player.name;
    label.className = "absolute left-0 top-0 whitespace-nowrap rounded bg-black/55 px-1.5 py-0.5 font-minecraft text-xs normal-case text-white";
    this.labels.append(label);
    this.group.add(figure.group);
    this.people.set(player.entity, { figure, label });
  }

  private remove(entity: number): void {
    const person = this.people.get(entity);
    person?.figure.dispose();
    person?.label.remove();
    this.people.delete(entity);
  }
}
