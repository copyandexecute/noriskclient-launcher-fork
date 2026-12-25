import * as THREE from "three";
import type { SkinVariant } from "../../../types/localSkin";
import type { Skin } from "./skin-texture";

type PartName = "head" | "body" | "rightArm" | "leftArm" | "rightLeg" | "leftLeg";

interface PartShape {
  size: [w: number, h: number, d: number];
  uv: [u: number, v: number];
  overlay: [u: number, v: number];
  from: [x: number, y: number, z: number];
  pivot: [x: number, y: number, z: number];
}

const PIXEL = 1 / 16;
const LEG = 6;
const TORSO = 9;
const HEAD_GROWTH = 1.55;
const SIZE = 1.12;
const BLEED = 0.04;
const SWING = 0.75;
const BOUNCE = 0.9;
const SEAT_HEIGHT = (LEG - 2) * PIXEL * SIZE;

export interface Pose {
  yaw: number;
  stride: number;
  effort: number;
  sitting: boolean;
  sneaking: boolean;
  breath: number;
}

const armShape = (side: 1 | -1, width: number): Pick<PartShape, "size" | "from" | "pivot"> => ({
  size: [width, TORSO, 4],
  from: [side > 0 ? 0 : -width, 1 - TORSO, -2],
  pivot: [side * 4, LEG + TORSO - 1, 0],
});

function partShapes(variant: SkinVariant): Record<PartName, PartShape> {
  const arm = variant === "slim" ? 3 : 4;
  return {
    head: { size: [8, 8, 8], uv: [0, 0], overlay: [32, 0], from: [-4, 0, -4], pivot: [0, LEG + TORSO, 0] },
    body: { size: [8, TORSO, 4], uv: [16, 16], overlay: [16, 32], from: [-4, 0, -2], pivot: [0, LEG, 0] },
    rightArm: { ...armShape(-1, arm), uv: [40, 16], overlay: [40, 32] },
    leftArm: { ...armShape(1, arm), uv: [32, 48], overlay: [48, 48] },
    rightLeg: { size: [4, LEG, 4], uv: [0, 16], overlay: [0, 32], from: [-2, -LEG, -2], pivot: [-2, LEG, 0] },
    leftLeg: { size: [4, LEG, 4], uv: [16, 48], overlay: [0, 48], from: [-2, -LEG, -2], pivot: [2, LEG, 0] },
  };
}

class GeometryBuilder {
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];

  box(shape: PartShape, [u, v]: [number, number], grow: number): this {
    const [w, h, d] = shape.size;
    const textureHeight = w === 8 && d === 8 ? 8 : 12;
    const [x0, y0, z0] = shape.from.map((value) => value - grow);
    const [x1, y1, z1] = shape.from.map((value, axis) => value + shape.size[axis] + grow);
    const side = v + d;
    this.face([x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1], [u + d, side, w, textureHeight]);
    this.face([x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0], [u + d * 2 + w, side, w, textureHeight]);
    this.face([x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0], [u, side, d, textureHeight]);
    this.face([x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [u + d + w, side, d, textureHeight]);
    this.face([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [u + d, v, w, d]);
    this.face([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [u + d + w, v, w, d]);
    return this;
  }

  private face(a: number[], b: number[], c: number[], d: number[], [u, v, w, h]: number[]): void {
    const first = this.positions.length / 3;
    this.positions.push(...[...a, ...b, ...c, ...d].map((value) => value * PIXEL));
    const [left, right, top, bottom] = [u + BLEED, u + w - BLEED, v + BLEED, v + h - BLEED].map((texel) => texel / 64);
    this.uvs.push(left, 1 - top, right, 1 - top, right, 1 - bottom, left, 1 - bottom);
    this.indices.push(first, first + 3, first + 2, first, first + 2, first + 1);
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}

export class FigureParts {
  private readonly built = new Map<SkinVariant, Record<PartName, THREE.BufferGeometry>>();

  geometries(variant: SkinVariant): Record<PartName, THREE.BufferGeometry> {
    const known = this.built.get(variant);
    if (known) return known;
    const entries = Object.entries(partShapes(variant)).map(([name, shape]) => [
      name,
      new GeometryBuilder().box(shape, shape.uv, 0).box(shape, shape.overlay, 0.4).build(),
    ]);
    const parts = Object.fromEntries(entries) as Record<PartName, THREE.BufferGeometry>;
    this.built.set(variant, parts);
    return parts;
  }

  dispose(): void {
    for (const parts of this.built.values()) Object.values(parts).forEach((geometry) => geometry.dispose());
    this.built.clear();
  }
}

export class Figure {
  readonly group = new THREE.Group();
  private readonly parts: Record<PartName, THREE.Mesh>;
  private readonly material: THREE.MeshLambertMaterial;
  private readonly shapes = partShapes("classic");
  private readonly library: FigureParts;

  constructor(library: FigureParts, skin: Skin) {
    this.library = library;
    this.material = new THREE.MeshLambertMaterial({ map: skin.texture, emissiveMap: skin.texture, emissive: 0x000000, alphaTest: 0.5 });
    this.group.scale.setScalar(SIZE);
    this.parts = Object.fromEntries(
      Object.entries(this.shapes).map(([name, shape]) => [name, this.addPart(name as PartName, shape, skin.variant)]),
    ) as Record<PartName, THREE.Mesh>;
    this.parts.head.scale.setScalar(HEAD_GROWTH);
  }

  private addPart(name: PartName, shape: PartShape, variant: SkinVariant): THREE.Mesh {
    const mesh = new THREE.Mesh(this.library.geometries(variant)[name], this.material);
    mesh.position.set(...shape.pivot).multiplyScalar(PIXEL);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  wear(skin: Skin): void {
    this.material.map?.dispose();
    this.material.map = this.material.emissiveMap = skin.texture;
    const geometries = this.library.geometries(skin.variant);
    for (const [name, mesh] of Object.entries(this.parts)) mesh.geometry = geometries[name as PartName];
  }

  glow(light: THREE.Color): void {
    this.material.emissive.copy(light);
  }

  place(x: number, y: number, z: number, pose: Pose): void {
    const { head, body, rightArm, leftArm, rightLeg, leftLeg } = this.parts;
    const { sitting } = pose;
    const crouch = pose.sneaking && !sitting ? 1 : 0;
    const swing = sitting ? 0 : Math.sin(pose.stride) * pose.effort * SWING;
    const bounce = sitting ? 0 : Math.abs(Math.sin(pose.stride)) * pose.effort * BOUNCE * PIXEL;
    const breath = Math.sin(pose.breath) * 0.25 * PIXEL;
    this.group.position.set(x, y + bounce - (sitting ? SEAT_HEIGHT : 0), z);
    this.group.rotation.y = -pose.yaw * (Math.PI / 180);
    rightLeg.rotation.x = sitting ? -Math.PI / 2 : swing;
    leftLeg.rotation.x = sitting ? -Math.PI / 2 : -swing;
    rightLeg.rotation.y = sitting ? 0.12 : 0;
    leftLeg.rotation.y = sitting ? -0.12 : 0;
    rightArm.rotation.set(sitting ? -0.7 : -swing + crouch * 0.4, 0, -0.06);
    leftArm.rotation.set(sitting ? -0.7 : swing + crouch * 0.4, 0, 0.06);
    body.rotation.x = crouch * 0.45;
    const [lean, drop] = [crouch * 3.6 * PIXEL, crouch * 1.4 * PIXEL];
    for (const arm of [rightArm, leftArm]) {
      arm.position.y = this.shapes.leftArm.pivot[1] * PIXEL - drop + breath;
      arm.position.z = lean * 0.8;
    }
    head.position.y = this.shapes.head.pivot[1] * PIXEL - drop + breath;
    head.position.z = lean;
    head.rotation.x = crouch * 0.12;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.material.map?.dispose();
    this.material.dispose();
  }
}
