import type { ResolvedCosmeticDto } from "../lib/cosmetics/cosmeticRendererAssets";
import type { McRealPost } from "./mcreal";

export interface PlayerMcRealProfile {
  pinned: (McRealPost | null)[];
  recent: McRealPost[];
  memberSince: number | null;
  playTimeMs: number;
  loginStreakDays: number;
  mcrealStreakDays: number;
}

export interface ShopItem {
  id: string;
  name: string;
  cosmeticType: string | null;
  rarity: string | null;
  priceCents: number | null;
  image: string | null;
  pieces: string[];
  shopPath: string | null;
  cosmetics: ResolvedCosmeticDto[];
}

export interface WornItem {
  card: Pick<ShopItem, "id" | "rarity" | "priceCents" | "image" | "shopPath"> | null;
  cosmetic: ResolvedCosmeticDto;
}
