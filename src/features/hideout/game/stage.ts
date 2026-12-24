import * as THREE from "three";

const PIXELS_PER_BLOCK = 32;
const EDGE = 2;
const DISTANCE = 3000;
const DEPTH_AROUND = 220;
const SHOWN_AT_LEAST = 8.5;
const LARGEST_BLOCK = 72;
const SMALLEST_BLOCK = 36;
const TILT = Math.SQRT1_2;

export interface ScreenPoint {
  x: number;
  y: number;
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly background = new THREE.Color(0x0b0d14);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera = new THREE.Camera();
  private readonly canvas: HTMLCanvasElement;
  private width = 1;
  private height = 1;
  private scale = 1;
  private zoom = 1;
  private shiftX = 0;
  private shiftY = 0;
  private centerU = 0;
  private centerV = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "low-power" });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = this.background;
    this.camera.rotation.x = -Math.PI / 4;
  }

  resize(width: number, height: number): void {
    const ratio = window.devicePixelRatio || 1;
    const wanted = Math.min(LARGEST_BLOCK, Math.max(SMALLEST_BLOCK, Math.min(width, height) / SHOWN_AT_LEAST));
    this.scale = Math.max(1, Math.round((wanted * ratio) / PIXELS_PER_BLOCK)) / ratio;
    this.width = width;
    this.height = height;
    const columns = Math.ceil(width / this.scale) + EDGE * 2;
    const rows = Math.ceil(height / this.scale) + EDGE * 2;
    this.renderer.setSize(columns, rows, false);
    this.canvas.style.width = `${columns * this.scale}px`;
    this.canvas.style.height = `${rows * this.scale}px`;
    this.setZoom(this.zoom);
  }

  setZoom(zoom: number): void {
    this.zoom = zoom;
    const near = DISTANCE - DEPTH_AROUND;
    const block = (PIXELS_PER_BLOCK * zoom * DISTANCE * 2) / near;
    const right = this.canvas.width / block;
    const top = (this.canvas.height / block) * TILT;
    this.camera.projectionMatrix.makePerspective(-right, right, top, -top, near, DISTANCE + DEPTH_AROUND);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
  }

  lookAt(x: number, y: number, z: number): void {
    const grid = PIXELS_PER_BLOCK * this.zoom;
    const u = Math.round(x * grid) / grid;
    const v = Math.round((y - z) * grid) / grid;
    this.camera.position.set(u, y + DISTANCE * TILT, y - v + DISTANCE * TILT);
    this.centerU = x;
    this.centerV = y - z;
    this.shiftX = (u - x) * grid * this.scale;
    this.shiftY = (y - z - v) * grid * this.scale;
  }

  render(): void {
    const left = (this.width - this.canvas.width * this.scale) / 2 + this.shiftX;
    const top = (this.height - this.canvas.height * this.scale) / 2 + this.shiftY;
    this.canvas.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    this.renderer.render(this.scene, this.camera);
  }

  toScreen(x: number, y: number, z: number, into: ScreenPoint): void {
    const block = PIXELS_PER_BLOCK * this.scale * this.zoom;
    into.x = this.width / 2 + (x - this.centerU) * block;
    into.y = this.height / 2 - (y - z - this.centerV) * block;
  }

  isVisible(point: ScreenPoint, margin: number): boolean {
    return point.x > -margin && point.y > -margin && point.x < this.width + margin && point.y < this.height + margin;
  }

  dispose(): void {
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
