import { BufferAttribute, BufferGeometry, CanvasTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three";
import type { Sign, Vec3 } from "../protocol";
import type { HideoutWorld } from "../world";
import { parseState } from "./blocks/block-state";
import { faced, spun } from "./blocks/boxes";
import { boxFace, type Quad } from "./blocks/quad";

const [WIDTH, HEIGHT] = [192, 96];
const LINE = 21;

function board(world: HideoutWorld, { at }: Sign): { front: Quad; back: Quad } | null {
  const { name, props } = parseState(world.get(...at).state);
  if (!name.endsWith("sign")) return null;
  const [bottom, top] = name.includes("hanging") ? [0, 10] : name.endsWith("wall_sign") ? [4.5, 12.5] : [8.5, 16.5];
  if (props.facing) {
    const depth = name.includes("hanging") ? 7 : 13.6;
    const [front] = faced([boxFace("north", [0, bottom, depth - 0.1], [16, top, 16], "")], props.facing);
    const [back] = faced([boxFace("south", [0, bottom, 0], [16, top, depth + 2.1], "")], props.facing);
    return { front, back };
  }
  const [front] = spun([boxFace("south", [0, bottom, 0], [16, top, 9.1], "")], props.rotation);
  const [back] = spun([boxFace("north", [0, bottom, 6.9], [16, top, 16], "")], props.rotation);
  return { front, back };
}

function textTexture(lines: string[]): CanvasTexture {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [WIDTH, HEIGHT];
  const context = canvas.getContext("2d")!;
  context.font = `${LINE - 3}px MinecraftTen, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#1c130b";
  lines.forEach((line, row) => context.fillText(line, WIDTH / 2, HEIGHT / 2 + (row - 1.5) * LINE, WIDTH - 12));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

function textMesh(quad: Quad, lines: string[], sign: Sign): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(quad.corners.flat()), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 1, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const material = new MeshBasicMaterial({ map: textTexture(lines), transparent: true, depthWrite: false });
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...sign.at);
  return mesh;
}

export class SignTexts {
  readonly group = new Group();

  update(world: HideoutWorld, isShown: (sign: Sign) => boolean): void {
    this.dispose();
    for (const sign of world.signs.values()) {
      const sides = isShown(sign) ? board(world, sign) : null;
      if (!sides) continue;
      if (sign.front.some(Boolean)) this.group.add(textMesh(sides.front, sign.front, sign));
      if (sign.back.some(Boolean)) this.group.add(textMesh(sides.back, sign.back, sign));
    }
  }

  cutAt(y: number | null): void {
    for (const text of this.group.children) text.visible = y === null || text.position.y < y;
  }

  showWhere(isShown: (at: Vec3) => boolean): void {
    for (const text of this.group.children) text.visible = isShown([text.position.x, text.position.y, text.position.z]);
  }

  dispose(): void {
    for (const text of [...this.group.children] as Mesh<BufferGeometry, MeshBasicMaterial>[]) {
      text.geometry.dispose();
      text.material.map?.dispose();
      text.material.dispose();
      this.group.remove(text);
    }
  }
}
