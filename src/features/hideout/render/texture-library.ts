import { DataArrayTexture, NearestFilter, NearestMipmapLinearFilter, SRGBColorSpace } from "three";
import { paintTexture } from "./textures/recipes.ts";
import { TILE } from "./textures/tile.ts";

const LAYERS = 1024;
const BYTES = TILE * TILE * 4;

function edgeColorSpread(pixels: Uint8Array): Uint8Array {
  const sum = [0, 0, 0, 0];
  for (let at = 0; at < BYTES; at += 4) {
    if (pixels[at + 3] === 0) continue;
    for (let i = 0; i < 3; i++) sum[i] += pixels[at + i];
    sum[3]++;
  }
  if (sum[3] === 0 || sum[3] === TILE * TILE) return pixels;
  const spread = pixels.slice();
  for (let at = 0; at < BYTES; at += 4) if (spread[at + 3] === 0) for (let i = 0; i < 3; i++) spread[at + i] = sum[i] / sum[3];
  return spread;
}

export class TextureLibrary {
  readonly atlas = new DataArrayTexture(new Uint8Array(BYTES * LAYERS), TILE, TILE, LAYERS);
  private readonly layers = new Map<string, number>();
  private readonly painted: ReadonlyMap<string, Uint8Array>;

  constructor(painted: ReadonlyMap<string, Uint8Array>) {
    this.painted = painted;
    this.atlas.colorSpace = SRGBColorSpace;
    this.atlas.magFilter = NearestFilter;
    this.atlas.minFilter = NearestMipmapLinearFilter;
    this.atlas.generateMipmaps = true;
    this.atlas.needsUpdate = true;
  }

  layer(name: string): number {
    const known = this.layers.get(name);
    if (known !== undefined) return known;
    if (this.layers.size === LAYERS) return 0;
    const layer = this.layers.size;
    this.layers.set(name, layer);
    const pixels = this.painted.get(name) ?? paintTexture(name).pixels;
    (this.atlas.image.data as Uint8Array).set(edgeColorSpread(pixels), layer * BYTES);
    this.atlas.needsUpdate = true;
    return layer;
  }

  dispose(): void {
    this.atlas.dispose();
  }
}
