import { LinearToneMapping, PerspectiveCamera, WebGLRenderer } from "three";
import { LOOK } from "../game/look";
import type { HideoutListing } from "../protocol";
import { type HideoutAssets, loadHideoutAssets } from "../render";
import { placeCamera } from "./camera";
import type { House } from "./house";
import { HouseShelf } from "./house-shelf";
import { houseRect, houseView } from "./view";

const SPIN = 0.13;
const HOVER_SPIN = 0.5;
const FRAME_BUDGET = 7;
const REST_PER_WORK = 1.4;
const SHARPEST = 2;
const AT_ONCE = 100;

interface Card {
  canvas: HTMLCanvasElement;
  listing: HideoutListing;
  visible: boolean;
  hovered: boolean;
  yaw: number;
  speed: number;
  drawnAt: number;
  drawnVersion: number | null;
  onShown(): void;
}

export interface CardHandle {
  update(listing: HideoutListing): void;
  setVisible(visible: boolean): void;
  setHovered(hovered: boolean): void;
  yaw(): number;
  redraw(): void;
  remove(): void;
}

export const sharpness = (): number => Math.min(SHARPEST, window.devicePixelRatio || 1);

export class Studio {
  readonly renderer: WebGLRenderer;
  private readonly assets: Promise<HideoutAssets>;
  private readonly camera = new PerspectiveCamera();
  private readonly cards = new Set<Card>();
  private readonly shelf: HouseShelf;
  private frame = 0;
  private restsUntil = 0;
  private turning = true;
  private disposed = false;
  private onStage: { listing: HideoutListing; show(house: House): void } | null = null;

  constructor(onBroken: () => void) {
    const broken = () => this.disposed || onBroken();
    this.assets = loadHideoutAssets();
    this.assets.catch(broken);
    this.renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = LinearToneMapping;
    this.renderer.toneMappingExposure = LOOK.brightness;
    this.renderer.setClearColor(0, 0);
    this.renderer.domElement.addEventListener("webglcontextlost", broken);
    this.shelf = new HouseShelf(this.assets, (id) => this.houseChanged(id), (id) => this.isInUse(id));
  }

  addCard(canvas: HTMLCanvasElement, listing: HideoutListing, onShown: () => void): CardHandle {
    const yaw = 0.5 + ((listing.id.charCodeAt(0) * 37 + listing.id.charCodeAt(1)) % 100) / 100;
    const card: Card = { canvas, listing, visible: false, hovered: false, yaw, speed: SPIN, drawnAt: 0, drawnVersion: null, onShown };
    this.cards.add(card);
    return {
      update: (latest) => {
        card.listing = latest;
        this.wake();
      },
      setVisible: (visible) => {
        card.visible = visible;
        if (!visible) this.shelf.forgetUnused();
        this.wake();
      },
      setHovered: (hovered) => (card.hovered = hovered),
      yaw: () => card.yaw,
      redraw: () => {
        card.drawnVersion = null;
        this.wake();
      },
      remove: () => this.cards.delete(card),
    };
  }

  setTurning(turning: boolean): void {
    this.turning = turning;
    this.wake();
  }

  takeStage(listing: HideoutListing, show: (house: House) => void): void {
    this.onStage = { listing, show };
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.houseChanged(listing.id);
  }

  leaveStage(): void {
    this.onStage = null;
    this.renderer.domElement.remove();
    this.wake();
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.disposed = true;
    this.cards.clear();
    this.shelf.dispose();
    this.assets.then((assets) => assets.dispose()).catch(() => {});
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private houseChanged(id: string): void {
    if (this.onStage?.listing.id === id) {
      const house = this.shelf.get(this.onStage.listing);
      if (house) this.onStage.show(house);
    }
    this.wake();
  }

  private isInUse(id: string): boolean {
    if (id === this.onStage?.listing.id) return true;
    for (const card of this.cards) if (card.visible && card.listing.id === id) return true;
    return false;
  }

  private wake(): void {
    if (this.frame === 0 && !this.disposed && !this.onStage) this.frame = requestAnimationFrame((now) => this.draw(now));
  }

  private draw(now: number): void {
    this.frame = 0;
    const start = performance.now();
    if (start < this.restsUntil) {
      this.wake();
      return;
    }
    const visible = [...this.cards].filter((card) => card.visible);
    const waiting = visible.filter((card) => this.isDue(card)).sort((a, b) => a.drawnAt - b.drawnAt);
    let drawn = 0;
    for (const card of waiting) {
      if (drawn && performance.now() - start > FRAME_BUDGET) break;
      if (this.drawCard(card, now)) drawn++;
    }
    if (drawn) this.restsUntil = performance.now() + (performance.now() - start) * REST_PER_WORK - FRAME_BUDGET;
    if (visible.some((card) => card.drawnVersion !== null && this.isDue(card)) || drawn) this.wake();
  }

  private isDue(card: Card): boolean {
    return this.turning || card.drawnVersion === null || card.drawnVersion < card.listing.version;
  }

  private drawCard(card: Card, now: number): boolean {
    const house = this.shelf.get(card.listing);
    const { width, height } = card.canvas;
    if (!house || !width || !height) return false;
    if (!this.turning && card.drawnVersion === house.world.version) return false;
    const seconds = card.drawnVersion === house.world.version ? Math.min(0.1, (now - card.drawnAt) / 1000) : AT_ONCE;
    this.turn(card, now);
    house.face(card.yaw);
    house.open.move(seconds);
    this.resize(width, height);
    const rect = houseRect({ x: 0, y: 0, width, height });
    placeCamera(this.camera, houseView(house.dollhouse, card.yaw, rect.width / rect.height), rect, width, height);
    this.renderer.render(house.scene, this.camera);
    const context = card.canvas.getContext("2d")!;
    context.clearRect(0, 0, width, height);
    context.drawImage(this.renderer.domElement, 0, 0);
    if (card.drawnVersion === null) card.onShown();
    card.drawnVersion = house.world.version;
    card.drawnAt = now;
    return true;
  }

  private resize(width: number, height: number): void {
    const { domElement } = this.renderer;
    if (domElement.width === width && domElement.height === height) return;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
  }

  private turn(card: Card, now: number): void {
    const seconds = card.drawnAt && this.turning ? Math.min(0.1, (now - card.drawnAt) / 1000) : 0;
    card.speed += ((card.hovered ? HOVER_SPIN : SPIN) - card.speed) * Math.min(1, seconds * 6);
    card.yaw += card.speed * seconds;
  }
}
