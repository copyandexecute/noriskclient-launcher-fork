import type { ModLoader } from "../types/profile";

export const loaderIcon = (loader: ModLoader): string =>
  `/icons/${loader === "vanilla" ? "minecraft" : loader}.png`;
