import { BoxGeometry, CircleGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial } from "three";
import type { LivePlayer, Vec3 } from "../protocol";
import { hash } from "../render/textures/color";

const UNIT = 1 / 16;
const FOLLOW = 12;
const STRIDE = 7;
const SWING = 0.7;
const LAMP = new Color(1, 0.72, 0.42);
const SKINS = [0xf0c8a0, 0xd9a070, 0x8d5a3a, 0xf4d6b8];
const box = new BoxGeometry(1, 1, 1);
const disc = new CircleGeometry(0.42, 20);
const shadowMaterial = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });

type Size = [number, number, number];

export class Figure {
  readonly group = new Group();
  readonly name: string;
  private readonly body = new Group();
  private readonly limbs: { joint: Group; phase: number; leg: boolean }[] = [];
  private readonly materials: MeshLambertMaterial[] = [];
  private readonly goal: Vec3;
  private yaw: number;
  private walked = 0;
  private effort = 0;
  private sitting: boolean;
  private sneaking: boolean;

  constructor(player: LivePlayer) {
    this.name = player.name;
    this.goal = [...player.at];
    this.yaw = player.yaw;
    this.sitting = player.sitting;
    this.sneaking = player.sneaking;
    this.build(hash(player.id));
    this.group.position.set(...player.at);
    this.body.rotation.y = this.wantedTurn();
  }

  moveTo(at: Vec3, yaw: number): void {
    at.forEach((part, axis) => (this.goal[axis] = part));
    this.yaw = yaw;
  }

  pose(sitting: boolean, sneaking: boolean): void {
    this.sitting = sitting;
    this.sneaking = sneaking;
  }

  update(seconds: number, lampLight: number): boolean {
    const share = 1 - Math.exp(-seconds * FOLLOW);
    const { position } = this.group;
    const before = position.clone();
    position.x += (this.goal[0] - position.x) * share;
    position.y += (this.goal[1] - position.y) * share;
    position.z += (this.goal[2] - position.z) * share;
    const moved = before.distanceTo(position);
    this.walked += moved;
    this.effort += (Math.min(1, moved / Math.max(seconds, 0.001) / 3) - this.effort) * share;
    const turn = Math.atan2(Math.sin(this.wantedTurn() - this.body.rotation.y), Math.cos(this.wantedTurn() - this.body.rotation.y));
    this.body.rotation.y += turn * share;
    this.swing();
    for (const material of this.materials) material.emissive.copy(material.color).multiply(LAMP).multiplyScalar(0.12 + lampLight * lampLight * 0.55);
    return moved > 0.0005 || Math.abs(turn) > 0.005;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.materials.forEach((material) => material.dispose());
  }

  private wantedTurn(): number {
    return (-this.yaw * Math.PI) / 180;
  }

  private swing(): void {
    const stride = Math.sin(this.walked * STRIDE * 0.55) * SWING * this.effort;
    for (const { joint, phase, leg } of this.limbs) joint.rotation.x = leg && this.sitting ? -Math.PI / 2 : stride * phase;
    this.body.position.y = this.sitting ? -10 * UNIT : 0;
    this.body.scale.y = this.sneaking && !this.sitting ? 0.88 : 1;
  }

  private build(seed: number): void {
    const skin = this.material(new Color(SKINS[seed % SKINS.length]));
    const shirt = this.material(new Color().setHSL(((seed >> 4) % 360) / 360, 0.6, 0.48));
    const trousers = this.material(new Color().setHSL(((seed >> 12) % 360) / 360, 0.35, 0.26));
    const hair = this.material(new Color().setHSL(0.03 + ((seed >> 20) % 12) / 100, 0.5, 0.12 + ((seed >> 24) % 5) * 0.08));
    const eyes = this.material(new Color(0x20222c));
    this.part(this.body, [8, 12, 4], [0, 18, 0], shirt);
    this.part(this.body, [8, 8, 8], [0, 28, 0], skin);
    this.part(this.body, [8.6, 3, 8.6], [0, 31.2, 0], hair);
    this.part(this.body, [8.6, 6, 2], [0, 28.8, -3.4], hair);
    for (const x of [-2, 2]) this.part(this.body, [1.4, 1.6, 0.4], [x, 27.6, 4.05], eyes);
    for (const side of [-1, 1]) {
      this.limb([4, 12, 4], [side * 2, 12, 0], trousers, side, true);
      this.limb([4, 12, 4], [side * 6, 23.5, 0], skin, -side, false);
    }
    const shadow = new Mesh(disc, shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    this.group.add(this.body, shadow);
  }

  private material(color: Color): MeshLambertMaterial {
    const material = new MeshLambertMaterial({ color });
    this.materials.push(material);
    return material;
  }

  private part(parent: Group, size: Size, at: Size, material: MeshLambertMaterial): void {
    const mesh = new Mesh(box, material);
    mesh.scale.set(size[0] * UNIT, size[1] * UNIT, size[2] * UNIT);
    mesh.position.set(at[0] * UNIT, at[1] * UNIT, at[2] * UNIT);
    parent.add(mesh);
  }

  private limb(size: Size, at: Size, material: MeshLambertMaterial, phase: number, leg: boolean): void {
    const joint = new Group();
    joint.position.set(at[0] * UNIT, at[1] * UNIT, at[2] * UNIT);
    this.part(joint, size, [0, -size[1] / 2, 0], material);
    this.body.add(joint);
    this.limbs.push({ joint, phase, leg });
  }
}
