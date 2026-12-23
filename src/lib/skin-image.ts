import { SKIN_SIZE, toEditablePixels, type SkinPixels } from "./skin-canvas";

function createContext(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas is not available");
  return context;
}

export async function loadSkinPixels(url: string): Promise<SkinPixels> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const context = createContext(image.width, image.height);
  context.drawImage(image, 0, 0);
  return toEditablePixels(context.getImageData(0, 0, image.width, image.height).data, image.height);
}

export function skinPixelsToUrl(pixels: SkinPixels): string {
  const context = createContext(SKIN_SIZE, SKIN_SIZE);
  context.putImageData(new ImageData(pixels, SKIN_SIZE, SKIN_SIZE), 0, 0);
  return context.canvas.toDataURL("image/png");
}
