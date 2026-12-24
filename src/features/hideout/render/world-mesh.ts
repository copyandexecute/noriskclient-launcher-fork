import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type DataTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  type Object3D,
  Points,
  type ShaderMaterial,
  Vector4,
  type WebGLRenderer,
} from "three";
import type { Vec3 } from "../protocol";
import type { HideoutWorld } from "../world";
import type { HideoutAssets } from "./assets";
import { BlockMaterials, EVERYTHING } from "./block-materials";
import { daylightAt } from "./daylight";
import { type Island, isOnIsland } from "./meshing/island";
import { closeMesh, openMesh, updateMesh } from "./meshing/mesh-client";
import type { Halo, MeshResult } from "./meshing/mesher";
import type { MeshAnswer } from "./meshing/messages";
import { type Buffers, POSITION_CENTER, POSITION_STEPS } from "./meshing/vertex-sink";
import { SignTexts } from "./signs";

export interface WorldLook {
  cutHeight?: number;
  island?: Island;
  shadowSize?: number;
  columnTops?: DataTexture;
  onChange?(): void;
}

const SUN_DISTANCE = 120;
const SHADOW_SIZE = 2048;
const JUST_BELOW = 0.001;

export class WorldMesh {
  readonly group = new Group();
  readonly ready: Promise<void>;
  private readonly world: HideoutWorld;
  private readonly assets: HideoutAssets;
  private readonly island: Island | null;
  readonly materials: BlockMaterials;
  private readonly sun = new DirectionalLight();
  private readonly sky = new HemisphereLight();
  private readonly sections = new Map<string, Group>();
  private readonly signs = new SignTexts();
  private readonly onChange?: () => void;
  private mesh = 0;
  private sentModels = 0;
  private cut: number | null;
  private capLayer = -1;
  private light: { sky: Uint8Array; block: Uint8Array } | null = null;
  private becameReady: () => void = () => {};

  constructor(world: HideoutWorld, assets: HideoutAssets, look: WorldLook = {}) {
    this.world = world;
    this.assets = assets;
    this.island = look.island ?? null;
    this.cut = look.cutHeight ?? null;
    this.onChange = look.onChange;
    this.materials = new BlockMaterials(assets.textures.atlas, world.size, look.columnTops);
    this.ready = new Promise((resolve) => (this.becameReady = resolve));
    this.placeSun(look.shadowSize ?? SHADOW_SIZE);
    this.group.add(this.sun, this.sun.target, this.sky, this.signs.group);
    this.open();
    this.signsChanged();
    this.setTime(world.time);
    this.setCutHeight(this.cut);
  }

  blocksChanged(cells: Vec3[]): void {
    this.capLayer = -1;
    this.setCutHeight(this.cut);
    this.signsChanged();
    if (this.island) {
      this.reopen();
      return;
    }
    const changes = cells
      .filter((at) => this.world.inside(...at))
      .map((at): [number, number] => [this.world.index(...at), this.world.cells[this.world.index(...at)]]);
    updateMesh({ type: "change", world: this.mesh, models: this.newModels(), changes });
  }

  furnitureChanged(): void {
    if (this.island) this.reopen();
    else updateMesh({ type: "pieces", world: this.mesh, pieces: this.pieces() });
  }

  signsChanged(): void {
    this.signs.update(this.world, ({ at }) => !this.island || isOnIsland(this.island, ...at));
    this.signs.cutAt(this.cut);
  }

  setCutHeight(y: number | null): void {
    this.cut = y;
    this.materials.cutAt(y);
    this.signs.cutAt(y);
    if (y !== null) this.capAt(Math.floor(y - JUST_BELOW));
    this.shadowsChanged();
  }

  columnTopsChanged(isShown: (at: Vec3) => boolean, opened: number, castsShadows: boolean): void {
    this.materials.openUp(opened);
    this.signs.showWhere(isShown);
    if (castsShadows) this.shadowsChanged();
  }

  setUnderground(amount: number): void {
    this.materials.shade(1 - amount);
    this.sun.intensity = 1 - amount;
  }

  setReveal(at: Vec3, radius: number | null): void {
    this.materials.reveal(at[0], at[2], radius ?? EVERYTHING);
    this.shadowsChanged();
  }

  setTime(time: number): void {
    const daylight = daylightAt(time);
    this.materials.light(daylight);
    const [x, y, z] = daylight.direction;
    this.sun.position.copy(this.sun.target.position);
    this.sun.position.x += x * SUN_DISTANCE;
    this.sun.position.y += y * SUN_DISTANCE;
    this.sun.position.z += z * SUN_DISTANCE;
    this.sun.color.setRGB(...daylight.sun).multiplyScalar(Math.PI * 0.8);
    this.sky.color.setRGB(...daylight.sky).multiplyScalar(Math.PI);
    this.sky.groundColor = new Color().setRGB(...daylight.fill).multiplyScalar(Math.PI);
    this.shadowsChanged();
  }

  lampLightAt([x, y, z]: Vec3): number {
    const cell: Vec3 = [Math.floor(x), Math.floor(y + 0.5), Math.floor(z)];
    if (!this.light || !this.world.inside(...cell)) return 0;
    return this.light.block[this.world.index(...cell)] / 15;
  }

  dispose(): void {
    closeMesh(this.mesh);
    this.becameReady();
    this.sections.forEach(disposeSection);
    this.sections.clear();
    this.signs.dispose();
    this.materials.dispose();
    this.sun.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }

  private open(): void {
    this.sentModels = 0;
    this.mesh = openMesh(
      {
        size: this.world.size,
        height: this.world.height,
        cells: this.world.cells.slice(),
        models: this.newModels(),
        pieces: this.pieces(),
        island: this.island,
        near: [this.world.spawn.at[0], this.world.spawn.at[2]],
      },
      (answer) => this.receive(answer),
    );
  }

  private reopen(): void {
    closeMesh(this.mesh);
    this.open();
  }

  private newModels() {
    const models = this.world.palette.slice(this.sentModels).map((block) => this.assets.model(block));
    this.sentModels = this.world.palette.length;
    return models;
  }

  private pieces() {
    return [...this.world.furniture.values()].map((piece) => this.assets.placed(piece));
  }

  private receive(answer: MeshAnswer): void {
    if (answer.type === "ready") this.becameReady();
    else if (answer.type === "light") this.light = answer;
    else this.showSection(answer.section, answer.result);
    this.shadowsChanged();
  }

  private showSection(name: string, result: MeshResult): void {
    const old = this.sections.get(name);
    if (old) disposeSection(old);
    const section = new Group();
    if (result.solid) section.add(this.blockMesh(result.solid, this.materials.solid, true));
    if (result.translucent) section.add(this.blockMesh(result.translucent, this.materials.translucent, false));
    if (result.halos.length) section.add(this.haloPoints(result.halos));
    this.sections.set(name, section);
    this.group.add(section);
  }

  private blockMesh(buffers: Buffers, material: ShaderMaterial, castShadow: boolean): Mesh {
    const geometry = new BufferGeometry();
    const positions = new BufferAttribute(buffers.positions, 4);
    geometry.setAttribute("position", positions);
    geometry.setAttribute("place", positions);
    geometry.setAttribute("surface", new BufferAttribute(buffers.surfaces, 4));
    geometry.setAttribute("normal", new BufferAttribute(buffers.normals, 4, true));
    geometry.setAttribute("light", new BufferAttribute(buffers.lights, 4));
    geometry.setIndex(new BufferAttribute(buffers.indices, 1));
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, material);
    mesh.scale.setScalar(1 / POSITION_STEPS);
    mesh.position.setScalar(POSITION_CENTER);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = this.materials.depth;
    mesh.renderOrder = castShadow ? 0 : 1;
    return mesh;
  }

  private haloPoints(halos: Halo[]): Points {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(halos.flatMap(({ at }) => at)), 3));
    geometry.setAttribute("tint", new BufferAttribute(new Float32Array(halos.flatMap(({ color }) => color)), 3));
    const points = new Points(geometry, this.materials.halo);
    const viewport = new Vector4();
    points.renderOrder = 2;
    points.onBeforeRender = (renderer: WebGLRenderer) => {
      this.materials.halo.uniforms.pixels.value = renderer.getCurrentViewport(viewport).w;
    };
    return points;
  }

  private capAt(layer: number): void {
    if (layer === this.capLayer) return;
    this.capLayer = layer;
    const { size } = this.world;
    const caps = this.materials.capData;
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const shown = !this.island || isOnIsland(this.island, x, layer, z);
        const cap = shown ? this.assets.capLayer(this.world.get(x, layer, z)) : 0;
        caps[(z * size + x) * 4] = cap & 0xff;
        caps[(z * size + x) * 4 + 1] = cap >> 8;
      }
    }
    this.materials.capsChanged();
  }

  private placeSun(shadowSize: number): void {
    const [x, z, radius, y] = this.island
      ? [this.island.x, this.island.z, this.island.radius + 3, this.island.floor]
      : [this.world.size / 2, this.world.size / 2, this.world.size * 0.72, this.world.spawn.at[1]];
    this.sun.target.position.set(x, y, z);
    this.sun.castShadow = true;
    const { shadow } = this.sun;
    shadow.autoUpdate = false;
    shadow.mapSize.set(shadowSize, shadowSize);
    shadow.normalBias = 0.04;
    shadow.bias = -0.0006;
    shadow.radius = 1.6;
    Object.assign(shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 10, far: SUN_DISTANCE * 2 });
    shadow.camera.updateProjectionMatrix();
  }

  private shadowsChanged(): void {
    this.sun.shadow.needsUpdate = true;
    this.onChange?.();
  }
}

function disposeSection(section: Object3D): void {
  section.removeFromParent();
  section.traverse((child) => {
    if (child instanceof Mesh || child instanceof Points) child.geometry.dispose();
  });
}
