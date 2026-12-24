import {
  AdditiveBlending,
  Color,
  type DataArrayTexture,
  DataTexture,
  DoubleSide,
  FrontSide,
  NearestFilter,
  NoBlending,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from "three";
import type { Daylight } from "./daylight";
import { BLOCK_FRAGMENT, BLOCK_VERTEX, DEPTH_FRAGMENT, DEPTH_VERTEX, HALO_FRAGMENT, HALO_VERTEX } from "./shaders";

const NOTHING_CUT = 1e5;
export const EVERYTHING = 1e5;
const LAMP = new Color(1.2, 0.78, 0.4);

export class BlockMaterials {
  readonly capData: Uint8Array;
  readonly solid: ShaderMaterial;
  readonly translucent: ShaderMaterial;
  readonly depth: ShaderMaterial;
  readonly halo: ShaderMaterial;
  private readonly capLayers: DataTexture;
  private readonly shared;

  constructor(atlas: DataArrayTexture, size: number, columnTops: DataTexture | null = null) {
    this.capData = new Uint8Array(size * size * 4);
    this.capLayers = new DataTexture(this.capData, size, size);
    this.capLayers.magFilter = this.capLayers.minFilter = NearestFilter;
    this.shared = {
      atlas: { value: atlas },
      cut: { value: NOTHING_CUT },
      reveal: { value: new Vector3(0, 0, EVERYTHING) },
      capLayers: { value: this.capLayers },
      capSize: { value: size },
      sunDirection: { value: new Vector3(0, 1, 0) },
      sunColor: { value: new Color() },
      skyColor: { value: new Color() },
      fillColor: { value: new Color() },
      lampColor: { value: LAMP },
      lampStrength: { value: 1 },
      opened: { value: 0 },
      columnTops: { value: columnTops },
      sunlight: { value: 1 },
    };
    this.solid = this.blockMaterial({ side: DoubleSide, shadowSide: DoubleSide, blending: NoBlending });
    this.translucent = this.blockMaterial({ side: FrontSide, transparent: true, depthWrite: false, defines: { SEE_THROUGH: "" } });
    this.depth = new ShaderMaterial({ vertexShader: DEPTH_VERTEX, fragmentShader: DEPTH_FRAGMENT, uniforms: this.shared, blending: NoBlending });
    this.halo = new ShaderMaterial({
      vertexShader: HALO_VERTEX,
      fragmentShader: HALO_FRAGMENT,
      uniforms: { reveal: this.shared.reveal, cut: this.shared.cut, columnTops: this.shared.columnTops, pixels: { value: 1 }, strength: { value: 0.3 } },
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    if (columnTops) for (const material of [this.solid, this.translucent, this.depth, this.halo]) material.defines.COLUMN_TOPS = "";
  }

  cutAt(y: number | null): void {
    this.shared.cut.value = y ?? NOTHING_CUT;
    this.shared.opened.value = y === null ? 0 : 1;
  }

  openUp(amount: number): void {
    this.shared.opened.value = amount;
  }

  shade(sunlight: number): void {
    this.shared.sunlight.value = sunlight;
  }

  capsChanged(): void {
    this.capLayers.needsUpdate = true;
  }

  reveal(x: number, z: number, radius: number): void {
    this.shared.reveal.value.set(x, z, radius);
  }

  light({ direction, sun, sky, fill, darkness }: Daylight): void {
    this.shared.sunDirection.value.set(...direction);
    this.shared.sunColor.value.setRGB(...sun);
    this.shared.skyColor.value.setRGB(...sky);
    this.shared.fillColor.value.setRGB(...fill);
    this.halo.uniforms.strength.value = 0.12 + darkness * 0.3;
    this.shared.lampStrength.value = 0.62 + darkness * 0.3;
  }

  dispose(): void {
    for (const material of [this.solid, this.translucent, this.depth, this.halo]) material.dispose();
    this.capLayers.dispose();
  }

  private blockMaterial(options: ConstructorParameters<typeof ShaderMaterial>[0]): ShaderMaterial {
    return new ShaderMaterial({
      vertexShader: BLOCK_VERTEX,
      fragmentShader: BLOCK_FRAGMENT,
      uniforms: { ...UniformsUtils.clone(UniformsLib.lights), ...this.shared },
      lights: true,
      ...options,
    });
  }
}
