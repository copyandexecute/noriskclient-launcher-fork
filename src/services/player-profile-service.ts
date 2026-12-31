import { invoke } from "@tauri-apps/api/core";
import type { SkinVariant } from "../types/localSkin";
import type { PlayerMcRealProfile, ShopItem, WornItem } from "../types/player-profile";

export const getPlayerMcRealProfile = (playerId: string): Promise<PlayerMcRealProfile> =>
  invoke("mcreal_get_profile", { playerId });

export const getWishlist = (playerId: string): Promise<ShopItem[]> => invoke("get_wishlist", { playerId });

const toShopItem = ({ card, cosmetic }: WornItem): ShopItem => ({
  id: cosmetic.cosmeticId,
  name: cosmetic.name,
  cosmeticType: cosmetic.type,
  rarity: card?.rarity ?? null,
  priceCents: card?.priceCents ?? null,
  image: card?.id === cosmetic.cosmeticId ? card.image : null,
  pieces: [cosmetic.cosmeticId],
  shopPath: card?.shopPath ?? null,
  cosmetics: [cosmetic],
});

export const getWornItems = async (playerId: string): Promise<ShopItem[]> =>
  (await invoke<WornItem[]>("get_worn_items", { playerId })).map(toShopItem);

export const getPlayerSkin = (playerId: string): Promise<{ base64: string; variant: SkinVariant }> =>
  invoke("get_player_skin", { playerId });
