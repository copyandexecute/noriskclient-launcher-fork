import * as THREE from "three";
import type { HideoutAssets } from "../render/assets";
import type { CompiledModel, CompiledQuad } from "../render/meshing/compiled";
import { UV_STEPS } from "../render/meshing/vertex-sink";
import type { HideoutWorld } from "../world";
import { UNCUT } from "./opening";

const SPEED = 7;
const LEAST_SPEED = 3;
const SKY_ON_CUTS = 230;
const LAMP_STEPS = 255;
const ROCK_SHADE = 105;
const [TOP, NORTH, SOUTH, WEST, EAST] = [1, 2, 3, 4, 5];
const NEIGHBOURS: readonly [dx: number, dz: number, facing: number][] = [[0, 1, NORTH], [0, -1, SOUTH], [1, 0, WEST], [-1, 0, EAST]];
const AROUND = [-1, 0, 1];
const FIRST_QUADS = 512;

export class Cutaway {
  readonly texture: THREE.DataTexture;
  readonly tops: Float32Array;
  readonly mesh: THREE.Mesh;
  private readonly goals: Float32Array;
  private readonly world: HideoutWorld;
  private readonly assets: HideoutAssets;
  private readonly lampAt: (x: number, y: number, z: number) => number;
  private models: CompiledModel[] = [];
  private skyline: Float32Array;
  private buffers = createBuffers(FIRST_QUADS);
  private quads = 0;
  isMoving = false;
  private dark = false;

  constructor(world: HideoutWorld, assets: HideoutAssets, skyline: Float32Array, lampAt: (x: number, y: number, z: number) => number) {
    this.world = world;
    this.assets = assets;
    this.skyline = skyline;
    this.lampAt = lampAt;
    this.tops = new Float32Array(world.size * world.size).fill(UNCUT);
    this.goals = this.tops.slice();
    this.texture = new THREE.DataTexture(this.tops, world.size, world.size, THREE.RedFormat, THREE.FloatType);
    this.texture.needsUpdate = true;
    this.mesh = new THREE.Mesh(this.buffers.geometry);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  aim(goals: Float32Array, dark: boolean, instantly: boolean): void {
    this.goals.set(goals);
    if (instantly) this.tops.set(goals);
    this.dark = dark;
    this.isMoving = true;
  }

  blocksChanged(skyline: Float32Array): void {
    this.skyline = skyline;
    this.close();
  }

  heightAt(x: number, z: number): number {
    const { size } = this.world;
    const [cx, cz] = [Math.floor(x), Math.floor(z)];
    return cx < 0 || cz < 0 || cx >= size || cz >= size ? UNCUT : this.tops[cz * size + cx];
  }

  move(seconds: number): boolean {
    if (!this.isMoving) return false;
    this.isMoving = false;
    for (let cell = 0; cell < this.tops.length; cell++) {
      const [shown, goal] = [this.tops[cell], this.goals[cell]];
      if (shown === goal) continue;
      const from = Math.min(shown, this.skyline[cell]);
      const to = Math.min(goal, this.skyline[cell]);
      const step = (Math.abs(to - from) * SPEED + LEAST_SPEED) * seconds;
      if (Math.abs(to - from) <= step) {
        this.tops[cell] = goal;
      } else {
        this.tops[cell] = from + Math.sign(to - from) * step;
        this.isMoving = true;
      }
    }
    this.texture.needsUpdate = true;
    this.close();
    return true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.buffers.geometry.dispose();
    this.texture.dispose();
  }

  private close(): void {
    this.quads = 0;
    const { size, palette } = this.world;
    for (let at = this.models.length; at < palette.length; at++) this.models.push(this.assets.model(palette[at]));
    for (let cell = 0; cell < this.tops.length; cell++) {
      if (this.tops[cell] >= this.skyline[cell]) continue;
      const [x, z] = [cell % size, Math.floor(cell / size)];
      this.closeTop(x, z, this.tops[cell]);
      for (const [dx, dz, facing] of NEIGHBOURS) this.closeSide(x, z, x + dx, z + dz, facing);
    }
    this.finish();
  }

  private modelAt(x: number, y: number, z: number): CompiledModel {
    return this.models[this.world.cells[this.world.index(x, y, z)]];
  }

  private closeTop(x: number, z: number, top: number): void {
    const y = Math.ceil(top) - 1;
    if (y < 0) return;
    const model = this.modelAt(x, y, z);
    const sliced = y + 1 - top;
    if (sliced > 0 ? !model.occludes : y + 1 >= this.world.height || !this.modelAt(x, y + 1, z).occludes) return;
    const buried = this.dark && this.isInsideRock(x, y, z);
    for (const quad of model.quads) if (quad.side === TOP) this.add(quad, x, y - sliced, z, buried);
  }

  private closeSide(x: number, z: number, nx: number, nz: number, facing: number): void {
    const { size } = this.world;
    if (nx < 0 || nz < 0 || nx >= size || nz >= size) return;
    const [own, other] = [z * size + x, nz * size + nx];
    const high = Math.min(this.tops[other], this.skyline[other], this.skyline[own]);
    for (let y = Math.max(0, Math.floor(this.tops[own])); y < high; y++) {
      if (!this.modelAt(x, y, z).occludes) continue;
      for (const quad of this.modelAt(nx, y, nz).quads) if (quad.side === facing) this.add(quad, nx, y, nz, false);
    }
  }

  private isInsideRock(x: number, y: number, z: number): boolean {
    const { world } = this;
    return AROUND.every((dx) => AROUND.every((dz) => !world.inside(x + dx, y, z + dz) || this.modelAt(x + dx, y, z + dz).occludes));
  }

  private add(quad: CompiledQuad, x: number, y: number, z: number, buried: boolean): void {
    if (this.quads === this.buffers.room) this.grow();
    const { place, surface, normal, light } = this.buffers;
    const isRock = this.dark && quad.side === TOP;
    const lamp = quad.side === TOP ? 0 : this.lampAt(x + quad.normal[0], y + quad.normal[1], z + quad.normal[2]) * LAMP_STEPS;
    for (let corner = 0; corner < 4; corner++) {
      const at = (this.quads * 4 + corner) * 4;
      place[at] = x + quad.corners[corner * 3];
      place[at + 1] = y + quad.corners[corner * 3 + 1];
      place[at + 2] = z + quad.corners[corner * 3 + 2];
      place[at + 3] = quad.layer;
      surface[at] = quad.uv[corner * 2] * UV_STEPS;
      surface[at + 1] = quad.uv[corner * 2 + 1] * UV_STEPS;
      surface[at + 2] = quad.glow * 255;
      for (let axis = 0; axis < 3; axis++) normal[at + axis] = quad.normal[axis] * (buried ? -127 : 127);
      light[at] = this.dark ? 0 : SKY_ON_CUTS;
      light[at + 1] = buried ? 0 : lamp;
      light[at + 2] = buried ? 0 : isRock ? ROCK_SHADE : 255;
    }
    this.quads++;
  }

  private grow(): void {
    const { geometry, place, surface, normal, light, room } = this.buffers;
    geometry.dispose();
    this.buffers = createBuffers(room * 2);
    this.buffers.place.set(place);
    this.buffers.surface.set(surface);
    this.buffers.normal.set(normal);
    this.buffers.light.set(light);
    this.mesh.geometry = this.buffers.geometry;
  }

  private finish(): void {
    const { geometry } = this.buffers;
    geometry.setDrawRange(0, this.quads * 6);
    for (const attribute of Object.values(geometry.attributes) as THREE.BufferAttribute[]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.quads * 16);
      attribute.needsUpdate = true;
    }
    this.mesh.visible = this.quads > 0;
  }
}

function createBuffers(room: number) {
  const place = new Float32Array(room * 16);
  const surface = new Uint8Array(room * 16);
  const normal = new Int8Array(room * 16);
  const light = new Uint8Array(room * 16);
  const indices = new Uint32Array(room * 6);
  for (let quad = 0; quad < room; quad++) indices.set([0, 1, 2, 0, 2, 3].map((corner) => quad * 4 + corner), quad * 6);
  const geometry = new THREE.BufferGeometry();
  const places = new THREE.BufferAttribute(place, 4);
  geometry.setAttribute("position", places);
  geometry.setAttribute("place", places);
  geometry.setAttribute("surface", new THREE.BufferAttribute(surface, 4));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute("light", new THREE.BufferAttribute(light, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return { room, geometry, place, surface, normal, light };
}
