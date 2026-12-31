import type { Vec3 } from "../../protocol.ts";

export const POSITION_STEPS = 480;
export const POSITION_CENTER = 64;
export const UV_STEPS = 15;

export interface Buffers {
  positions: Int16Array;
  surfaces: Uint8Array;
  normals: Int8Array;
  lights: Uint8Array;
  indices: Uint32Array;
}

const START = 1024;

export class VertexSink {
  private positions = new Int16Array(START * 4);
  private surfaces = new Uint8Array(START * 4);
  private normals = new Int8Array(START * 4);
  private lights = new Uint8Array(START * 4);
  private indices = new Uint32Array(START * 2);
  private vertices = 0;
  private indexCount = 0;

  vertex(x: number, y: number, z: number, layer: number): void {
    const at = this.vertices * 4;
    if (at === this.positions.length) this.grow();
    this.positions[at] = Math.round((x - POSITION_CENTER) * POSITION_STEPS);
    this.positions[at + 1] = Math.round((y - POSITION_CENTER) * POSITION_STEPS);
    this.positions[at + 2] = Math.round((z - POSITION_CENTER) * POSITION_STEPS);
    this.positions[at + 3] = layer;
  }

  surface(u: number, v: number, normal: Vec3, glow: number, wall: number): void {
    const at = this.vertices * 4;
    this.surfaces[at] = Math.round(u * UV_STEPS);
    this.surfaces[at + 1] = Math.round(v * UV_STEPS);
    this.surfaces[at + 2] = Math.round(glow * 255);
    this.surfaces[at + 3] = wall;
    for (let axis = 0; axis < 3; axis++) this.normals[at + axis] = Math.round(normal[axis] * 127);
  }

  light(sky: number, block: number, open: number): void {
    const at = this.vertices * 4;
    this.lights[at] = Math.round(sky * 17);
    this.lights[at + 1] = Math.round(block * 17);
    this.lights[at + 2] = Math.round(open * 255);
    this.vertices++;
  }

  quad(flipped: boolean): void {
    if (this.indexCount + 6 > this.indices.length) this.indices = enlarged(this.indices, new Uint32Array(this.indices.length * 2));
    const first = this.vertices - 4;
    const order = flipped ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
    for (const corner of order) this.indices[this.indexCount++] = first + corner;
  }

  finish(): Buffers | null {
    if (!this.vertices) return null;
    const length = this.vertices * 4;
    return {
      positions: this.positions.slice(0, length),
      surfaces: this.surfaces.slice(0, length),
      normals: this.normals.slice(0, length),
      lights: this.lights.slice(0, length),
      indices: this.indices.slice(0, this.indexCount),
    };
  }

  private grow(): void {
    const length = this.positions.length * 2;
    this.positions = enlarged(this.positions, new Int16Array(length));
    this.surfaces = enlarged(this.surfaces, new Uint8Array(length));
    this.normals = enlarged(this.normals, new Int8Array(length));
    this.lights = enlarged(this.lights, new Uint8Array(length));
  }
}

function enlarged<T extends Int16Array | Uint8Array | Int8Array | Uint32Array>(from: T, to: T): T {
  to.set(from);
  return to;
}
