import * as THREE from "three";
import { fetchPlayerSkinTexture } from "../../../hooks/useActiveSkinTexture";
import type { SkinVariant } from "../../../types/localSkin";

export interface Skin {
  texture: THREE.Texture;
  variant: SkinVariant;
}

const SKIN_TONES = ["#f2c9a1", "#e0ac7d", "#c68a5c", "#8d5a3a", "#ffd9b8"];
const HAIR = ["#3b2a20", "#6b4226", "#d9b25f", "#1f1d24", "#a34a2c", "#7a5cc4"];
const SHIRTS = ["#3fa7a0", "#d9534f", "#4f7fe0", "#e0a03c", "#7bbf4b", "#b65fc4", "#e3e3ea"];
const TROUSERS = ["#33415c", "#4a3f35", "#2e4a3a", "#55506b"];

function numberOf(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return hash >>> 0;
}

function canvas64(): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  return canvas.getContext("2d") as CanvasRenderingContext2D;
}

function toTexture(context: CanvasRenderingContext2D): THREE.Texture {
  const texture = new THREE.CanvasTexture(context.canvas);
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function drawnSkin(id: string): Skin {
  const seed = numberOf(id);
  const pick = (colors: string[], shift: number) => colors[(seed >>> shift) % colors.length];
  const context = canvas64();
  const paint = (color: string, ...rects: [number, number, number, number][]) => {
    context.fillStyle = color;
    for (const rect of rects) context.fillRect(...rect);
  };
  const [tone, hair, shirt, trousers] = [pick(SKIN_TONES, 0), pick(HAIR, 4), pick(SHIRTS, 9), pick(TROUSERS, 15)];
  paint(tone, [0, 8, 32, 8], [16, 0, 8, 8], [40, 16, 16, 16], [32, 48, 16, 16]);
  paint(hair, [8, 0, 8, 8], [0, 8, 32, 3], [24, 8, 8, 7], [0, 11, 3, 2], [21, 11, 3, 2], [8, 11, 1, 1], [15, 11, 1, 1]);
  paint("#ffffff", [9, 12, 1, 2], [14, 12, 1, 2]);
  paint("#2a2438", [10, 12, 1, 2], [13, 12, 1, 2]);
  paint(shirt, [16, 16, 24, 16], [40, 16, 16, 9], [32, 48, 16, 9]);
  paint("rgba(0, 0, 0, 0.18)", [20, 30, 8, 2], [16, 30, 24, 1]);
  paint(trousers, [0, 16, 16, 12], [16, 48, 16, 12]);
  paint("#3a3230", [0, 28, 16, 4], [16, 60, 16, 4]);
  return { texture: toTexture(context), variant: "classic" };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("skin image is broken"));
    image.src = url;
  });
}

function mirrorOldLimbs(context: CanvasRenderingContext2D): void {
  context.drawImage(context.canvas, 0, 16, 16, 16, 16, 48, 16, 16);
  context.drawImage(context.canvas, 40, 16, 16, 16, 32, 48, 16, 16);
}

export async function playerSkin(id: string): Promise<Skin | null> {
  const { textureUrl, variant } = await fetchPlayerSkinTexture(id);
  if (!textureUrl) return null;
  const image = await loadImage(textureUrl);
  const context = canvas64();
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 0, 0, 64, (64 * image.height) / image.width);
  if (image.height < image.width) mirrorOldLimbs(context);
  return { texture: toTexture(context), variant };
}
