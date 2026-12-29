import { invoke } from "@tauri-apps/api/core";
import { openExternalUrl } from "./tauri-service";

const STORE_PAGE = "https://www.xbox.com/games/store/minecraft-for-windows/9NBLGGH2JHXJ";

export const isBedrockInstalled = () => invoke<boolean>("is_bedrock_installed");

export const startBedrock = (server?: string) => invoke<void>("start_bedrock", { server });

export const openBedrockStorePage = () => openExternalUrl(STORE_PAGE);
