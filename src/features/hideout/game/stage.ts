import * as THREE from "three";
import { LOOK } from "./look";

const DEGREE = Math.PI / 180;
const MOST_PIXELS = 2;
const LEAST_QUALITY = 0.5;
const SLOW_FRAME = 24;
const PAUSE = 120;
const FRAMES_JUDGED = 45;
const LOWER_BY = 0.8;
const BRIGHTNESS = 1.12;
const [NEAREST, FARTHEST] = [50, 170];

export interface ScreenPoint {
  x: number;
  y: number;
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly background = new THREE.Color(0x0b0d14);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera = new THREE.PerspectiveCamera(LOOK.fov);
  private readonly projected = new THREE.Vector3();
  private width = 1;
  private height = 1;
  private tall = LOOK.tall;
  private zoom = 1;
  private quality = 1;
  private lastRender = 0;
  private slowness = 0;
  private judged = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.LinearToneMapping;
    this.renderer.toneMappingExposure = BRIGHTNESS;
    this.scene.background = this.background;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.tall = width < height ? LOOK.tallOnPhone : LOOK.tall;
    this.camera.aspect = this.width / this.height;
    this.renderer.setPixelRatio(Math.min(MOST_PIXELS, window.devicePixelRatio || 1) * this.quality);
    this.renderer.setSize(this.width, this.height, false);
  }

  setZoom(zoom: number): void {
    this.zoom = zoom;
  }

  lookAt(x: number, y: number, z: number, yaw: number): void {
    const distance = this.tall / this.zoom / 2 / Math.tan((LOOK.fov * DEGREE) / 2);
    const [flat, rise] = [Math.cos(LOOK.pitch * DEGREE) * distance, Math.sin(LOOK.pitch * DEGREE) * distance];
    this.camera.position.set(x + Math.sin(yaw * DEGREE) * flat, y + rise, z + Math.cos(yaw * DEGREE) * flat);
    this.camera.near = Math.max(2, distance - NEAREST);
    this.camera.far = distance + FARTHEST;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(x, y, z);
    this.camera.updateMatrixWorld();
  }

  render(now: number): void {
    this.renderer.render(this.scene, this.camera);
    this.judge(now - this.lastRender);
    this.lastRender = now;
  }

  toScreen(x: number, y: number, z: number, into: ScreenPoint): void {
    this.projected.set(x, y, z).project(this.camera);
    into.x = (this.projected.x + 1) * 0.5 * this.width;
    into.y = (1 - this.projected.y) * 0.5 * this.height;
  }

  isVisible(point: ScreenPoint, margin: number): boolean {
    return point.x > -margin && point.y > -margin && point.x < this.width + margin && point.y < this.height + margin;
  }

  dispose(): void {
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private judge(frame: number): void {
    if (frame > PAUSE || this.quality <= LEAST_QUALITY) return;
    this.slowness += frame;
    if (++this.judged < FRAMES_JUDGED) return;
    const slow = this.slowness / this.judged > SLOW_FRAME;
    this.judged = this.slowness = 0;
    if (!slow) return;
    this.quality *= LOWER_BY;
    this.resize(this.width, this.height);
  }
}
