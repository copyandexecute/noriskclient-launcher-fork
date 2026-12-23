import { invoke } from "@tauri-apps/api/core";

import {
  toRendererCosmetic,
  type ResolvedCosmetic,
  type ResolvedCosmeticDto,
} from "../lib/cosmetics/cosmeticRendererAssets";
import { getCapeImageUrl } from "./cape-service";

export interface EquippedCosmetics {
  cosmetics: ResolvedCosmetic[];
  customCapeHash: string | null;
}

interface EquippedCosmeticsDto {
  cosmetics: ResolvedCosmeticDto[];
  customCapeHash: string | null;
}

export interface Outfit extends EquippedCosmetics {
  id: string;
  name: string;
  active: boolean;
}

interface OutfitDto extends EquippedCosmeticsDto {
  id: string;
  name: string;
  active: boolean;
}

export function capeCosmetic(capeId: string, texture: string): ResolvedCosmetic {
  return {
    cosmeticId: `cape:${capeId}`,
    name: "Cape",
    type: "CAPE",
    urls: {
      geo: "",
      texture,
      metadataJson: {
        id: `cape:${capeId}`,
        name: "Cape",
        type: "CAPE",
        path: "cape",
        defaultSettings: {
          scale: 1,
          previewScale: 1,
          offset: { x: 0, y: 0, z: 0 },
          previewOffset: { x: 0, y: 0, z: 0 },
        },
      },
    },
  };
}

function fromDto(dto: EquippedCosmeticsDto): EquippedCosmetics {
  const cosmetics = dto.cosmetics.map(toRendererCosmetic);

  const customCapeHash = dto.customCapeHash ?? null;
  if (customCapeHash) cosmetics.push(capeCosmetic(customCapeHash, getCapeImageUrl(customCapeHash, false)));

  return { cosmetics, customCapeHash };
}

export async function getEquippedCosmetics(
  playerIdentifier: string
): Promise<EquippedCosmetics> {
  const dto = await invoke<EquippedCosmeticsDto>("get_equipped_cosmetics", {
    playerIdentifier,
  });
  return fromDto(dto);
}

export async function getEquippedCosmeticsCached(
  playerIdentifier: string
): Promise<EquippedCosmetics | null> {
  const dto = await invoke<EquippedCosmeticsDto | null>("get_equipped_cosmetics_cached", {
    playerIdentifier,
  });
  return dto ? fromDto(dto) : null;
}

export async function getOutfits(): Promise<Outfit[]> {
  const outfits = await invoke<OutfitDto[]>("get_outfits");
  return outfits.map((dto) => ({ id: dto.id, name: dto.name, active: dto.active, ...fromDto(dto) }));
}

export async function equipOutfit(outfitId: string): Promise<void> {
  await invoke<void>("equip_outfit", { outfitId });
}
