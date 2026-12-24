import * as THREE from "three";
import { collisionBoxes } from "./block-shape";
import type { Grid } from "./movement";

const SIZE = 12;
const DEEPEST = 6;
const ABOVE_GROUND = 0.03;

function drawShadow(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d") as CanvasRenderingContext2D;
  context.fillStyle = "#ffffff";
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2) < SIZE / 2) context.fillRect(x, y, 1, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  return texture;
}

export function groundBelow(grid: Grid, x: number, y: number, z: number): number | null {
  const [cellX, cellY, cellZ] = [Math.floor(x), Math.floor(y + 0.1), Math.floor(z)];
  for (let below = cellY; below >= cellY - DEEPEST; below--) {
    let top = -Infinity;
    for (const box of collisionBoxes(grid.get(cellX, below, cellZ))) {
      const height = below + box[4];
      if (height <= y + 0.1) top = Math.max(top, height);
    }
    if (top > -Infinity) return top;
  }
  return null;
}

export class Shadows {
  private readonly geometry = new THREE.PlaneGeometry(0.72, 0.72).rotateX(-Math.PI / 2);
  private readonly material = new THREE.MeshBasicMaterial({
    map: drawShadow(),
    alphaTest: 0.5,
    color: 0x000000,
    opacity: 0.32,
    transparent: true,
    depthWrite: false,
  });

  create(): THREE.Mesh {
    const shadow = new THREE.Mesh(this.geometry, this.material);
    shadow.renderOrder = 1;
    return shadow;
  }

  place(shadow: THREE.Mesh, grid: Grid, x: number, y: number, z: number, hidden: boolean): void {
    const ground = hidden ? null : groundBelow(grid, x, y, z);
    shadow.visible = ground !== null;
    if (ground === null) return;
    shadow.position.set(x, ground + ABOVE_GROUND, z);
    shadow.scale.setScalar(Math.max(0.55, 1 - (y - ground) * 0.15));
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.map?.dispose();
    this.material.dispose();
  }
}
