import * as THREE from "three";
import type { HideoutAssets } from "../render/assets";
import type { HideoutWorld } from "../world";

const JUST_BELOW = 0.001;
const AROUND = [-1, 0, 1];
const INSIDE_ROCK = 0xffff;

const VERTEX = /* glsl */ `
varying vec2 vAt;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vAt = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
precision highp sampler2DArray;

uniform sampler2DArray atlas;
uniform sampler2D layers;
uniform vec3 light;

varying vec2 vAt;

const vec3 ROCK = vec3(0.028, 0.031, 0.05);

float layerOf(vec2 cell) {
  vec4 stored = texelFetch(layers, ivec2(cell), 0);
  return floor(stored.r * 255.0 + 0.5) + floor(stored.g * 255.0 + 0.5) * 256.0;
}

void main() {
  float layer = layerOf(floor(vAt));
  if (layer < 0.5) discard;
  if (layer > ${INSIDE_ROCK - 0.5}) {
    gl_FragColor = vec4(ROCK, 1.0);
    return;
  }
  vec4 texel = textureLod(atlas, vec3(fract(vAt), layer - 1.0), 0.0);
  gl_FragColor = vec4(texel.rgb * light, 1.0);
  #include <colorspace_fragment>
}
`;

export class WallTops {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly world: HideoutWorld;
  private readonly assets: HideoutAssets;
  private readonly data: Uint8Array;
  private readonly layers: THREE.DataTexture;
  private row = -1;

  constructor(world: HideoutWorld, assets: HideoutAssets, light: THREE.Color) {
    const { size } = world;
    this.world = world;
    this.assets = assets;
    this.data = new Uint8Array(size * size * 4);
    this.layers = new THREE.DataTexture(this.data, size, size);
    const uniforms = { atlas: { value: assets.textures.atlas }, layers: { value: this.layers }, light: { value: light } };
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms });
    const plane = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2).translate(size / 2, 0, size / 2);
    this.mesh = new THREE.Mesh(plane, material);
    this.mesh.visible = false;
  }

  cutAt(height: number | null): void {
    this.mesh.visible = height !== null;
    if (height === null) return;
    this.mesh.position.y = height;
    const row = Math.floor(height - JUST_BELOW);
    if (row !== this.row) this.fill(row);
  }

  blocksChanged(): void {
    if (this.row >= 0) this.fill(this.row);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.layers.dispose();
  }

  private fill(row: number): void {
    this.row = row;
    const { size } = this.world;
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const layer = this.layerAt(x, row, z);
        this.data[(z * size + x) * 4] = layer & 0xff;
        this.data[(z * size + x) * 4 + 1] = layer >> 8;
      }
    }
    this.layers.needsUpdate = true;
  }

  private layerAt(x: number, y: number, z: number): number {
    const block = this.world.get(x, y, z);
    if (!block.full) return 0;
    const isEdge = AROUND.some((dz) => AROUND.some((dx) => !this.world.get(x + dx, y, z + dz).full));
    return isEdge ? this.assets.capLayer(block) : INSIDE_ROCK;
  }
}
