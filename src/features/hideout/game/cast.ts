import * as THREE from "three";
import type { LivePlayer, Vec3 } from "../protocol";
import type { HideoutWorld } from "../world";
import { Figure, FigureParts, type Pose } from "./figure";
import { layOut, NameTag } from "./labels";
import { Shadows } from "./shadow";
import { drawnSkin, playerSkin } from "./skin-texture";
import type { ScreenPoint } from "./stage";
import { type Spot, Track, turnToward } from "./track";

const STRIDE_PER_BLOCK = 3.4;
const FULL_EFFORT = 3.5;
const TURN_SPEED = 14;
const BREATH_SPEED = 2.2;
const HEAD_ABOVE = 2.12;
const HEAD_ABOVE_SITTING = 1.86;
const BREATH_EVERY = 0.07;
const TAG_MARGIN = 140;
const LAMP_LIGHT = new THREE.Color(0.62, 0.42, 0.22);

export interface Screen {
  readonly scene: THREE.Object3D;
  toScreen(x: number, y: number, z: number, into: ScreenPoint): void;
  isVisible(point: ScreenPoint, margin: number): boolean;
}

export interface Surroundings {
  readonly world: HideoutWorld;
  lampLightAt(at: Vec3): number;
  isShown(x: number, y: number, z: number): boolean;
  isUnderRoof(x: number, y: number, z: number): boolean;
}

class Actor {
  readonly figure: Figure;
  readonly shadow: THREE.Mesh;
  readonly tag: NameTag;
  readonly track: Track;
  readonly spot: Spot;
  readonly pose: Pose;
  gone = false;
  private lastX: number;
  private lastZ: number;

  constructor(player: LivePlayer, figure: Figure, shadow: THREE.Mesh, tag: NameTag, now: number) {
    const [x, y, z] = player.at;
    this.figure = figure;
    this.shadow = shadow;
    this.tag = tag;
    this.spot = { x, y, z, yaw: player.yaw };
    this.track = new Track(this.spot, now);
    this.pose = { yaw: player.yaw, stride: 0, effort: 0, sitting: player.sitting, sneaking: player.sneaking, breath: player.entity };
    this.lastX = x;
    this.lastZ = z;
  }

  animate(seconds: number): boolean {
    const { pose, spot } = this;
    const speed = Math.hypot(spot.x - this.lastX, spot.z - this.lastZ) / Math.max(seconds, 0.001);
    this.lastX = spot.x;
    this.lastZ = spot.z;
    const goal = pose.sitting ? 0 : Math.min(1, speed / FULL_EFFORT);
    pose.effort += (goal - pose.effort) * Math.min(1, seconds * 12);
    if (pose.effort < 0.01) pose.effort = 0;
    pose.stride = pose.effort ? pose.stride + speed * seconds * STRIDE_PER_BLOCK : 0;
    pose.breath += seconds * BREATH_SPEED;
    const yaw = turnToward(pose.yaw, spot.yaw, Math.min(1, seconds * TURN_SPEED));
    const turning = Math.abs(yaw - pose.yaw) > 0.05;
    pose.yaw = turning ? yaw : spot.yaw;
    return turning || pose.effort > 0;
  }
}

export class Cast {
  private readonly screen: Screen;
  private readonly overlay: HTMLElement;
  private readonly parts = new FigureParts();
  private readonly shadows = new Shadows();
  private readonly actors = new Map<number, Actor>();
  private readonly light = new THREE.Color();
  private readonly tags: NameTag[] = [];
  private readonly lampSpot: Vec3 = [0, 0, 0];
  private own: number | null = null;
  private restingFor = 0;
  private changed = true;

  constructor(screen: Screen, overlay: HTMLElement) {
    this.screen = screen;
    this.overlay = overlay;
  }

  enter(players: LivePlayer[], own: number | null, now: number): void {
    this.clear();
    this.own = own;
    for (const player of players) this.join(player, now);
  }

  join(player: LivePlayer, now: number): void {
    this.leave(player.entity);
    const isOwn = player.entity === this.own;
    const figure = new Figure(this.parts, drawnSkin(player.id));
    const actor = new Actor(player, figure, this.shadows.create(), new NameTag(this.overlay, player.name, isOwn), now);
    this.screen.scene.add(figure.group, actor.shadow);
    this.actors.set(player.entity, actor);
    this.changed = true;
    playerSkin(player.id).then(
      (skin) => {
        if (!skin) return;
        if (actor.gone) return skin.texture.dispose();
        figure.wear(skin);
        this.changed = true;
      },
      () => {},
    );
  }

  leave(entity: number): void {
    const actor = this.actors.get(entity);
    if (!actor) return;
    actor.gone = true;
    actor.figure.dispose();
    actor.shadow.removeFromParent();
    actor.tag.remove();
    this.actors.delete(entity);
    this.changed = true;
  }

  moved(entity: number, x: number, y: number, z: number, yaw: number, now: number): void {
    if (entity !== this.own) this.actors.get(entity)?.track.push({ x, y, z, yaw }, now);
  }

  setPose(entity: number, sitting: boolean, sneaking: boolean): void {
    const actor = this.actors.get(entity);
    if (!actor) return;
    actor.pose.sitting = sitting;
    actor.pose.sneaking = sneaking;
    this.changed = true;
  }

  sit(entity: number, [x, y, z]: Vec3, now: number): void {
    const actor = this.actors.get(entity);
    if (actor && entity !== this.own) actor.track.push({ x, y, z, yaw: actor.spot.yaw }, now);
  }

  say(entity: number, text: string, now: number): void {
    this.actors.get(entity)?.tag.say(text, now);
  }

  putOwn(x: number, y: number, z: number, yaw: number): void {
    const spot = this.own === null ? undefined : this.actors.get(this.own)?.spot;
    if (spot) Object.assign(spot, { x, y, z, yaw });
  }

  update(around: Surroundings, now: number, seconds: number, moving: boolean): boolean {
    let active = this.changed || moving;
    this.changed = false;
    for (const [entity, actor] of this.actors) {
      if (entity !== this.own) active = actor.track.read(now, actor.spot) || active;
      active = actor.animate(seconds) || active;
      this.show(actor, around);
    }
    this.restingFor = active ? 0 : this.restingFor + seconds;
    if (this.restingFor < BREATH_EVERY) return active;
    this.restingFor = 0;
    return true;
  }

  private show({ spot, pose, figure, shadow }: Actor, around: Surroundings): void {
    const hidden = !around.isShown(spot.x, spot.y, spot.z);
    figure.place(spot.x, spot.y, spot.z, pose);
    figure.group.visible = !hidden;
    this.shadows.place(shadow, around.world, spot.x, spot.y, spot.z, pose.sitting || hidden);
    this.lampSpot[0] = spot.x;
    this.lampSpot[1] = spot.y;
    this.lampSpot[2] = spot.z;
    const lamp = around.lampLightAt(this.lampSpot);
    figure.glow(this.light.copy(LAMP_LIGHT).multiplyScalar(lamp * lamp));
  }

  placeTags(now: number, around: Surroundings): void {
    this.tags.length = 0;
    for (const { spot, pose, figure, tag } of this.actors.values()) {
      tag.update(now);
      this.screen.toScreen(spot.x, spot.y + (pose.sitting ? HEAD_ABOVE_SITTING : HEAD_ABOVE), spot.z, tag.anchor);
      tag.show(figure.group.visible && this.screen.isVisible(tag.anchor, TAG_MARGIN) && !around.isUnderRoof(spot.x, spot.y, spot.z));
      if (tag.isShown) this.tags.push(tag);
    }
    layOut(this.tags);
  }

  clear(): void {
    for (const entity of [...this.actors.keys()]) this.leave(entity);
  }

  dispose(): void {
    this.clear();
    this.parts.dispose();
    this.shadows.dispose();
  }
}
