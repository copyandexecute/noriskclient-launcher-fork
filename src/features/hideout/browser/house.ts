import { Scene } from "three";
import { type Dollhouse, dollhouseOf, type HideoutAssets, WorldMesh } from "../render";
import type { HideoutWorld } from "../world";

const SHADOW_SIZE = 1024;

export class House {
  readonly scene = new Scene();
  world: HideoutWorld;
  dollhouse: Dollhouse;
  mesh: WorldMesh;
  onChange: () => void = () => {};
  private readonly assets: HideoutAssets;
  private disposed = false;

  constructor(world: HideoutWorld, assets: HideoutAssets) {
    this.assets = assets;
    this.world = world;
    this.dollhouse = dollhouseOf(world);
    this.mesh = this.build(world, this.dollhouse);
    this.scene.add(this.mesh.group);
  }

  async rebuild(world: HideoutWorld): Promise<void> {
    const dollhouse = dollhouseOf(world);
    const mesh = this.build(world, dollhouse);
    await mesh.ready;
    if (this.disposed) {
      mesh.dispose();
      return;
    }
    this.mesh.dispose();
    this.scene.add(mesh.group);
    Object.assign(this, { world, dollhouse, mesh });
    this.onChange();
  }

  wholeWorld(cutHeight: number): WorldMesh {
    return new WorldMesh(this.world, this.assets, { cutHeight });
  }

  dispose(): void {
    this.disposed = true;
    this.mesh.dispose();
  }

  private build(world: HideoutWorld, { island, cut }: Dollhouse): WorldMesh {
    return new WorldMesh(world, this.assets, { island, cutHeight: cut, shadowSize: SHADOW_SIZE, onChange: () => this.onChange() });
  }
}
