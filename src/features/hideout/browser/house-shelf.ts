import { loadWorld } from "../connection";
import type { HideoutListing } from "../protocol";
import type { HideoutAssets } from "../render";
import { House } from "./house";

const DOWNLOADS = 2;
const KEPT = 12;
const RETRY_MS = 15000;

export class HouseShelf {
  private readonly houses = new Map<string, House>();
  private readonly orders = new Map<string, HideoutListing>();
  private readonly loading = new Map<string, AbortController>();
  private readonly failedAt = new Map<string, number>();
  private readonly assets: Promise<HideoutAssets>;
  private readonly changed: (id: string) => void;
  private readonly inUse: (id: string) => boolean;

  constructor(assets: Promise<HideoutAssets>, changed: (id: string) => void, inUse: (id: string) => boolean) {
    this.assets = assets;
    this.changed = changed;
    this.inUse = inUse;
  }

  get(listing: HideoutListing): House | undefined {
    const house = this.houses.get(listing.id);
    if (!house || house.world.version < listing.version) this.order(listing);
    if (!house) return undefined;
    this.houses.delete(listing.id);
    this.houses.set(listing.id, house);
    return house;
  }

  forgetUnused(): void {
    for (const id of this.orders.keys()) if (!this.inUse(id)) this.orders.delete(id);
    for (const [id, download] of this.loading) if (!this.inUse(id)) download.abort();
  }

  dispose(): void {
    this.orders.clear();
    this.loading.forEach((download) => download.abort());
    this.houses.forEach((house) => house.dispose());
    this.houses.clear();
  }

  private order(listing: HideoutListing): void {
    const { id } = listing;
    if (this.loading.has(id) || performance.now() - (this.failedAt.get(id) ?? -RETRY_MS) < RETRY_MS) return;
    this.orders.set(id, listing);
    this.loadNext();
  }

  private loadNext(): void {
    for (const listing of this.orders.values()) {
      if (this.loading.size >= DOWNLOADS) return;
      this.orders.delete(listing.id);
      void this.load(listing);
    }
  }

  private async load({ id }: HideoutListing): Promise<void> {
    const download = new AbortController();
    this.loading.set(id, download);
    try {
      const [assets, world] = await Promise.all([this.assets, loadWorld(id, download.signal)]);
      const shown = this.houses.get(id);
      if (shown) await shown.rebuild(world);
      else await this.furnish(id, new House(world, assets), download.signal);
    } catch {
      if (!download.signal.aborted) this.failedAt.set(id, performance.now());
    } finally {
      this.loading.delete(id);
      this.changed(id);
      this.loadNext();
    }
  }

  private async furnish(id: string, house: House, signal: AbortSignal): Promise<void> {
    await house.mesh.ready;
    if (signal.aborted) {
      house.dispose();
      return;
    }
    this.houses.set(id, house);
    this.makeRoom();
  }

  private makeRoom(): void {
    for (const [id, house] of this.houses) {
      if (this.houses.size <= KEPT) return;
      if (this.inUse(id)) continue;
      house.dispose();
      this.houses.delete(id);
    }
  }
}
