import * as THREE from "three";
import type { LivePlayer, Vec3 } from "../protocol";
import type { HideoutWorld } from "../world";
import { Figure, FigureParts, type Pose } from "./figure";
import { NameTag } from "./labels";
import type { Scenery } from "./scenery";
import { Shadows } from "./shadow";
import { drawnSkin, playerSkin } from "./skin-texture";
import type { ScreenPoint, Stage } from "./stage";
import { type Spot, Track } from "./track";

const FRAMES_PER_BLOCK = 2.1;
const HEAD_ABOVE = 2.55;
const HEAD_ABOVE_SITTING = 2.1;
const TAG_MARGIN = 140;
const LAMP_LIGHT = new THREE.Color(1, 0.9, 0.74);

class Actor {
  readonly figure: Figure;
  readonly shadow: THREE.Mesh;
  readonly tag: NameTag;
  readonly track: Track;
  readonly spot: Spot;
  readonly pose: Pose;
  gone = false;
  private standing = 0;
  private lastX: number;
  private lastZ: number;

  constructor(player: LivePlayer, figure: Figure, shadow: THREE.Mesh, tag: NameTag, now: number) {
    const [x, y, z] = player.at;
    this.figure = figure;
    this.shadow = shadow;
    this.tag = tag;
    this.spot = { x, y, z, yaw: player.yaw };
    this.track = new Track(this.spot, now);
    this.pose = { yaw: player.yaw, stride: 0, sitting: player.sitting, sneaking: player.sneaking, breath: 0 };
    this.lastX = x;
    this.lastZ = z;
  }

  animate(seconds: number, breath: number): void {
    const distance = Math.hypot(this.spot.x - this.lastX, this.spot.z - this.lastZ);
    this.lastX = this.spot.x;
    this.lastZ = this.spot.z;
    this.pose.yaw = this.spot.yaw;
    this.pose.breath = breath;
    if (distance > 0.002) {
      this.standing = 0;
      this.pose.stride += distance * FRAMES_PER_BLOCK;
      return;
    }
    this.standing += seconds;
    if (this.standing > 0.09) this.pose.stride = 0.99;
  }
}

export class Cast {
  private readonly stage: Stage;
  private readonly overlay: HTMLElement;
  private readonly accent: string;
  private readonly parts = new FigureParts();
  private readonly shadows = new Shadows();
  private readonly actors = new Map<number, Actor>();
  private readonly light = new THREE.Color();
  private readonly point: ScreenPoint = { x: 0, y: 0 };
  private readonly lampSpot: Vec3 = [0, 0, 0];
  private own: number | null = null;
  private breath = 0;
  private changed = true;

  constructor(stage: Stage, overlay: HTMLElement, accent: string) {
    this.stage = stage;
    this.overlay = overlay;
    this.accent = accent;
  }

  enter(players: LivePlayer[], own: number | null, now: number): void {
    this.clear();
    this.own = own;
    for (const player of players) this.join(player, now);
  }

  join(player: LivePlayer, now: number): void {
    this.leave(player.entity);
    const isOwn = player.entity === this.own;
    const figure = new Figure(this.parts, drawnSkin(player.id), isOwn ? this.accent : null);
    const actor = new Actor(player, figure, this.shadows.create(), new NameTag(this.overlay, player.name, isOwn), now);
    this.stage.scene.add(figure.group, actor.shadow);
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

  update({ world, cut, light, mesh }: Scenery, now: number, seconds: number, moving: boolean): boolean {
    let active = this.changed || moving;
    this.changed = false;
    const breath = Math.floor(now / 640) % 2;
    if (breath !== this.breath) active = true;
    this.breath = breath;
    for (const [entity, actor] of this.actors) {
      if (entity !== this.own) active = actor.track.read(now, actor.spot) || active;
      actor.animate(seconds, breath);
      this.show(actor, world, cut);
      this.lampSpot[0] = actor.spot.x;
      this.lampSpot[1] = actor.spot.y;
      this.lampSpot[2] = actor.spot.z;
      const lamp = mesh.lampLightAt(this.lampSpot);
      actor.figure.tint(this.light.lerpColors(light, LAMP_LIGHT, lamp * lamp));
    }
    return active;
  }

  private show({ spot, pose, figure, shadow }: Actor, world: HideoutWorld, cut: number | null): void {
    const hidden = cut !== null && spot.y >= cut;
    figure.place(spot.x, spot.y, spot.z, pose);
    figure.group.visible = !hidden;
    this.shadows.place(shadow, world, spot.x, spot.y, spot.z, pose.sitting || hidden);
  }

  placeTags(now: number): void {
    for (const { spot, pose, figure, tag } of this.actors.values()) {
      tag.update(now);
      this.stage.toScreen(spot.x, spot.y + (pose.sitting ? HEAD_ABOVE_SITTING : HEAD_ABOVE), spot.z, this.point);
      tag.place(this.point, figure.group.visible && this.stage.isVisible(this.point, TAG_MARGIN));
    }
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
