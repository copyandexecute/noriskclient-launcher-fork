import { invoke } from "@tauri-apps/api/core";

import {
  toRendererCosmetic,
  type ResolvedCosmetic,
  type ResolvedCosmeticDto,
} from "../lib/cosmetics/cosmeticRendererAssets";
import { customTexture } from "../lib/cosmetics/custom-texture";
import { getCapeImageUrl } from "./cape-service";

export interface EquippedCosmetics {
  cosmetics: ResolvedCosmetic[];
  customCapeHash: string | null;
}

interface EquippedCosmeticsDto {
  cosmetics: ResolvedCosmeticDto[];
  customCapeHash: string | null;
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

async function toWornCosmetic(dto: ResolvedCosmeticDto): Promise<ResolvedCosmetic> {
  const cosmetic = toRendererCosmetic(dto);
  const skinUrl = dto.urls.customTexture;
  if (!skinUrl) return cosmetic;
  const texture = await customTexture(cosmetic.urls, skinUrl).catch(() => cosmetic.urls.texture);
  return { ...cosmetic, urls: { ...cosmetic.urls, texture } };
}

async function fromDto(dto: EquippedCosmeticsDto): Promise<EquippedCosmetics> {
  const cosmetics = await Promise.all(dto.cosmetics.map(toWornCosmetic));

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
