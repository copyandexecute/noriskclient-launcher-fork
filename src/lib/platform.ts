const platform = import.meta.env.TAURI_ENV_PLATFORM;
export const isMac = platform === "darwin";
export const isMobile = platform === "android" || platform === "ios";
