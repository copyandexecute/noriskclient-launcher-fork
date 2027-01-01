const SKIN_SIZE = 64;

const MIRRORED_LIMBS = [
  { from: [0, 16], to: [16, 48] },
  { from: [40, 16], to: [32, 48] },
];

const MIRRORED_FACES = [
  { from: [4, 0], to: [4, 0], height: 4 },
  { from: [8, 0], to: [8, 0], height: 4 },
  { from: [8, 4], to: [0, 4], height: 12 },
  { from: [4, 4], to: [4, 4], height: 12 },
  { from: [0, 4], to: [8, 4], height: 12 },
  { from: [12, 4], to: [12, 4], height: 12 },
];

interface Size {
  width: number;
  height: number;
}

export function skinFillsModel(model: Size): boolean {
  return model.width <= SKIN_SIZE && model.height <= SKIN_SIZE;
}

export function skinAreaOnTexture(model: Size, texture: Size): Size {
  return {
    width: (SKIN_SIZE * texture.width) / model.width,
    height: (SKIN_SIZE * texture.height) / model.height,
  };
}

async function modelSize(geoUrl: string): Promise<Size> {
  const geo = await (await fetch(geoUrl)).json();
  const description = geo["minecraft:geometry"]?.[0]?.description;
  return {
    width: description?.texture_width ?? SKIN_SIZE,
    height: description?.texture_height ?? SKIN_SIZE,
  };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("texture failed to load"));
    image.src = url;
  });
}

function pixelCanvas({ width, height }: Size): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no 2d canvas");
  context.imageSmoothingEnabled = false;
  return context;
}

function withBothArmsAndLegs(skin: HTMLImageElement): CanvasImageSource {
  if (skin.width !== skin.height * 2) return skin;
  const context = pixelCanvas({ width: SKIN_SIZE, height: SKIN_SIZE });
  context.drawImage(skin, 0, 0, SKIN_SIZE, SKIN_SIZE / 2);
  context.scale(-1, 1);
  for (const limb of MIRRORED_LIMBS) {
    for (const { from, to, height } of MIRRORED_FACES) {
      context.drawImage(
        context.canvas,
        limb.from[0] + from[0], limb.from[1] + from[1], 4, height,
        -(limb.to[0] + to[0] + 4), limb.to[1] + to[1], 4, height,
      );
    }
  }
  return context.canvas;
}

export async function customTexture(urls: { geo: string; texture: string }, skinUrl: string): Promise<string> {
  const model = await modelSize(urls.geo);
  if (skinFillsModel(model)) return skinUrl;

  const [texture, skin] = await Promise.all([loadImage(urls.texture), loadImage(skinUrl)]);
  const area = skinAreaOnTexture(model, texture);
  const context = pixelCanvas(texture);
  context.drawImage(texture, 0, 0);
  context.clearRect(0, 0, area.width, area.height);
  context.drawImage(withBothArmsAndLegs(skin), 0, 0, area.width, area.height);
  return context.canvas.toDataURL();
}
