import { loadCatalog, loadPack } from "../connection";
import type { BlockState, Catalog, FurnitureKind, Piece, Vec3 } from "../protocol";
import { type BlockModel, blockModel, finished, type PackModels } from "./blocks/block-model";
import { type JsonModel, jsonModelQuads } from "./blocks/json-model";
import { type Quad, turnedY } from "./blocks/quad";
import { fallbackBox } from "./blocks/shapes";
import { type CompiledModel, type CompiledQuad, NO_GROUP, type PlacedModel } from "./meshing/compiled";
import { TextureLibrary } from "./texture-library";
import { TILE } from "./textures/tile";
import { readZip } from "./zip";

const MODEL = /^assets\/([^/]+)\/models\/item\/(.+)\.json$/;
const TEXTURE = /^assets\/([^/]+)\/textures\/(?:block|item)\/(.+)\.png$/;

const WARM: Vec3 = [1, 0.62, 0.26];
const HALOS: [RegExp, Vec3][] = [
  [/soul/, [0.22, 0.8, 0.92]],
  [/^copper_/, [0.4, 0.95, 0.5]],
  [/redstone_flame|lava|fire/, [1, 0.36, 0.14]],
  [/sea_lantern|end_rod|verdant/, [0.62, 0.86, 0.95]],
  [/portal|amethyst|pearlescent/, [0.66, 0.4, 1]],
  [/pink|magenta|horn_coral/, [1, 0.32, 0.62]],
  [/blue|cyan|screen/, [0.3, 0.6, 1]],
];
const HALO_LIGHT = 7;

export class HideoutAssets {
  readonly textures: TextureLibrary;
  readonly furniture: ReadonlyMap<string, FurnitureKind>;
  private readonly packModels: PackModels;
  private readonly groups = new Map<string, number>();
  private readonly blocks = new Map<string, { model: CompiledModel; cap: number }>();
  private readonly pieces = new Map<string, Omit<PlacedModel, "at">>();

  constructor(catalog: Catalog, packModels: PackModels, packTextures: ReadonlyMap<string, Uint8Array>) {
    this.furniture = new Map(catalog.furniture.map((kind) => [kind.id, kind]));
    this.packModels = packModels;
    this.textures = new TextureLibrary(packTextures);
  }

  model(block: BlockState): CompiledModel {
    return this.compiled(block).model;
  }

  capLayer(block: BlockState): number {
    return this.compiled(block).cap;
  }

  placed({ kind, at, turn }: Piece): PlacedModel {
    const key = `${kind}/${turn & 3}`;
    let model = this.pieces.get(key);
    if (!model) {
      const quads = finished(turnedY(this.packModels.get(`nrc_hideout:${kind}`) ?? fallbackBox("oak_planks"), turn + 2));
      model = { quads: this.compileQuads(quads, null), halo: haloOf(quads) };
      this.pieces.set(key, model);
    }
    return { at, ...model };
  }

  dispose(): void {
    this.textures.dispose();
  }

  private compiled(block: BlockState) {
    let entry = this.blocks.get(block.state);
    if (!entry) {
      const model = blockModel(block, this.packModels);
      entry = { model: this.compile(model, block.light), cap: model.cap ? this.textures.layer(model.cap) + 1 : 0 };
      this.blocks.set(block.state, entry);
    }
    return entry;
  }

  private compile(model: BlockModel, light: number): CompiledModel {
    return {
      quads: this.compileQuads(model.quads, model.group),
      raised: model.raised && this.compileQuads(model.raised, model.group),
      occludes: model.occludes,
      dims: model.dims,
      natural: model.natural,
      fills: model.fills.map((name) => this.group(name)),
      light,
      halo: light >= HALO_LIGHT ? haloOf(model.quads) : null,
    };
  }

  private compileQuads(quads: Quad[], group: string | null): CompiledQuad[] {
    return quads.map((quad) => {
      const fluid = quad.texture === "water" || quad.texture === "lava" ? quad.texture : null;
      const owner = fluid ?? group;
      return {
        corners: quad.corners.flat(),
        uv: quad.uv.flat(),
        normal: quad.normal,
        layer: this.textures.layer(quad.texture),
        side: quad.side,
        glow: quad.glow,
        translucent: quad.translucent,
        group: owner ? this.group(owner) : NO_GROUP,
      };
    });
  }

  private group(name: string): number {
    const known = this.groups.get(name);
    if (known !== undefined) return known;
    this.groups.set(name, this.groups.size);
    return this.groups.size - 1;
  }
}

function haloOf(quads: Quad[]): Vec3 | null {
  const glowing = quads.find((quad) => quad.glow > 0.4);
  if (!glowing) return null;
  return HALOS.find(([rule]) => rule.test(glowing.texture))?.[1] ?? WARM;
}

async function readTexture(png: Uint8Array): Promise<Uint8Array> {
  const image = await createImageBitmap(new Blob([png as Uint8Array<ArrayBuffer>], { type: "image/png" }));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TILE;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingEnabled = false;
  const frame = Math.min(image.width, image.height);
  context.drawImage(image, 0, 0, frame, frame, 0, 0, TILE, TILE);
  image.close();
  return new Uint8Array(context.getImageData(0, 0, TILE, TILE).data);
}

async function readPack(files: Map<string, Uint8Array>) {
  const models: PackModels = new Map();
  const textures = new Map<string, Uint8Array>();
  for (const [path, bytes] of files) {
    const [model, texture] = [MODEL.exec(path), TEXTURE.exec(path)];
    if (model) models.set(`${model[1]}:${model[2]}`, jsonModelQuads(JSON.parse(new TextDecoder().decode(bytes)) as JsonModel));
    if (texture) textures.set(`${texture[1]}:${texture[2]}`, await readTexture(bytes));
  }
  return { models, textures };
}

export async function loadHideoutAssets(): Promise<HideoutAssets> {
  const catalog = await loadCatalog();
  const { models, textures } = await readPack(await readZip(await loadPack(catalog)));
  return new HideoutAssets(catalog, models, textures);
}
