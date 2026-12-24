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

export interface Pose {
  yaw: number;
  stride: number;
  sitting: boolean;
  sneaking: boolean;
  breath: number;
}

const PIXEL = 1 / 16;
const LEG = 9;
const TORSO = 10;
const HEAD_GROWTH = 1.3;
const LEAN = 0.3;
const DEPTH_KEPT = 0.25;
const SWING = 0.85;
const GRASS_DEPTH = 0.55;
const THICKNESS = 1.8;
const STRIDE_FRAMES = [0, 1, 0, -1];
const SHADES = { up: 1, down: 0.55, south: 0.94, north: 0.94, east: 0.76, west: 0.76 };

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
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  box(shape: PartShape, [u, v]: [number, number], grow: number): this {
    const [w, h, d] = shape.size;
    const textureHeight = w === 8 && d === 8 ? 8 : 12;
    const [x0, y0, z0] = shape.from.map((value) => value - grow);
    const [x1, y1, z1] = shape.from.map((value, axis) => value + shape.size[axis] + grow);
    const side = v + d;
    this.face([x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1], [u + d, side, w, textureHeight], SHADES.south);
    this.face([x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0], [u + d * 2 + w, side, w, textureHeight], SHADES.north);
    this.face([x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0], [u, side, d, textureHeight], SHADES.west);
    this.face([x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [u + d + w, side, d, textureHeight], SHADES.east);
    this.face([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [u + d, v, w, d], SHADES.up);
    this.face([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [u + d + w, v, w, d], SHADES.down);
    return this;
  }

  private face(a: number[], b: number[], c: number[], d: number[], [u, v, w, h]: number[], shade: number): void {
    const first = this.positions.length / 3;
    this.positions.push(...[...a, ...b, ...c, ...d].map((value) => value * PIXEL));
    this.uvs.push(u / 64, 1 - v / 64, (u + w) / 64, 1 - v / 64, (u + w) / 64, 1 - (v + h) / 64, u / 64, 1 - (v + h) / 64);
    for (let i = 0; i < 12; i++) this.colors.push(shade);
    this.indices.push(first, first + 3, first + 2, first, first + 2, first + 1);
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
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

interface FootLine {
  value: number;
}

function keepDepthAtFeet(shader: THREE.WebGLProgramParametersWithUniforms, footLine: FootLine): void {
  shader.uniforms.footLine = footLine;
  shader.vertexShader = `uniform float footLine;\n${shader.vertexShader}`.replace(
    "#include <project_vertex>",
    `vec4 standing = modelMatrix * vec4(transformed, 1.0);
    standing.yz += max(0.0, footLine - standing.z) * ${1 - DEPTH_KEPT};
    vec4 mvPosition = viewMatrix * standing;
    gl_Position = projectionMatrix * mvPosition;`,
  );
}

function skinMaterial(skin: Skin, footLine: FootLine): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ map: skin.texture, vertexColors: true, alphaTest: 0.5 });
  material.onBeforeCompile = (shader) => keepDepthAtFeet(shader, footLine);
  return material;
}

function ghostMaterial(color: THREE.ColorRepresentation, footLine: FootLine): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color, depthFunc: THREE.GreaterDepth, depthWrite: false });
  material.customProgramCacheKey = () => "hideout-ghost";
  material.onBeforeCompile = (shader) => {
    keepDepthAtFeet(shader, footLine);
    shader.vertexShader = shader.vertexShader.replace(
      "gl_Position = projectionMatrix * mvPosition;",
      `gl_Position = projectionMatrix * (mvPosition + vec4(0.0, 0.0, ${GRASS_DEPTH}, 0.0));`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "void main() {",
      "void main() {\n  if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) > 0.5) discard;",
    );
  };
  return material;
}

export class Figure {
  readonly group = new THREE.Group();
  private readonly turning = new THREE.Group();
  private readonly parts: Record<PartName, THREE.Mesh>;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly ghost: THREE.MeshBasicMaterial | null;
  private readonly shapes = partShapes("classic");
  private readonly library: FigureParts;
  private readonly footLine: FootLine = { value: 0 };

  constructor(library: FigureParts, skin: Skin, ghostColor: THREE.ColorRepresentation | null) {
    this.library = library;
    this.material = skinMaterial(skin, this.footLine);
    this.ghost = ghostColor === null ? null : ghostMaterial(ghostColor, this.footLine);
    this.group.add(this.turning);
    this.group.rotation.x = -LEAN;
    this.parts = Object.fromEntries(
      Object.entries(this.shapes).map(([name, shape]) => [name, this.addPart(name as PartName, shape, skin.variant)]),
    ) as Record<PartName, THREE.Mesh>;
    for (const mesh of Object.values(this.parts)) mesh.scale.z = THICKNESS;
    this.parts.head.scale.setScalar(HEAD_GROWTH);
  }

  private addPart(name: PartName, shape: PartShape, variant: SkinVariant): THREE.Mesh {
    const geometry = this.library.geometries(variant)[name];
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.renderOrder = 3;
    mesh.position.set(...shape.pivot).multiplyScalar(PIXEL);
    if (this.ghost) {
      const ghost = new THREE.Mesh(geometry, this.ghost);
      ghost.renderOrder = 2;
      mesh.add(ghost);
    }
    this.turning.add(mesh);
    return mesh;
  }

  wear(skin: Skin): void {
    this.material.map?.dispose();
    this.material.map = skin.texture;
    const geometries = this.library.geometries(skin.variant);
    for (const [name, mesh] of Object.entries(this.parts)) {
      mesh.geometry = geometries[name as PartName];
      for (const ghost of mesh.children) (ghost as THREE.Mesh).geometry = mesh.geometry;
    }
  }

  tint(light: THREE.Color): void {
    this.material.color.copy(light);
  }

  place(x: number, y: number, z: number, pose: Pose): void {
    const { head, body, rightArm, leftArm, rightLeg, leftLeg } = this.parts;
    const swing = pose.sitting ? 0 : STRIDE_FRAMES[Math.floor(pose.stride) & 3] * SWING;
    const bounce = swing !== 0 && !pose.sitting ? PIXEL : 0;
    const crouch = pose.sneaking && !pose.sitting ? 2 * PIXEL : 0;
    const sunk = pose.sitting ? (LEG - 2) * PIXEL : crouch;
    this.footLine.value = z;
    this.group.position.set(x, y + bounce - sunk, z);
    this.turning.rotation.y = -Math.round(pose.yaw / 45) * (Math.PI / 4);
    rightLeg.rotation.x = pose.sitting ? -1.45 : swing;
    leftLeg.rotation.x = pose.sitting ? -1.45 : -swing;
    rightArm.rotation.x = pose.sitting ? -0.6 : -swing * 0.8;
    leftArm.rotation.x = pose.sitting ? -0.6 : swing * 0.8;
    const chest = pose.breath * 0.5 * PIXEL;
    body.rotation.x = crouch ? 0.35 : 0;
    head.position.y = this.shapes.head.pivot[1] * PIXEL - crouch * 0.6 + chest;
    head.position.z = crouch ? 3 * PIXEL : 0;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.material.map?.dispose();
    this.material.dispose();
    this.ghost?.dispose();
  }
}
