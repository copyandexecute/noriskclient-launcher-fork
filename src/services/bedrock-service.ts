import { invoke } from "@tauri-apps/api/core";
import { platform } from "../lib/platform";
import { openExternalUrl } from "./tauri-service";

const STORE_PAGES: Record<string, string> = {
  android: "https://play.google.com/store/apps/details?id=com.mojang.minecraftpe",
  ios: "https://apps.apple.com/app/id479516143",
  windows: "https://www.xbox.com/games/store/minecraft-for-windows/9NBLGGH2JHXJ",
};

export const isBedrockInstalled = () => invoke<boolean>("is_bedrock_installed");

export const startBedrock = (server?: string) => invoke<void>("start_bedrock", { server });

export const openBedrockStorePage = () => openExternalUrl(STORE_PAGES[platform] ?? STORE_PAGES.windows);
