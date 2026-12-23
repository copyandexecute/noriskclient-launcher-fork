import { create } from "zustand";
import { persist } from "zustand/middleware";

export type QualityLevel = "low" | "medium" | "high";

interface QualitySettingsState {
  qualityLevel: QualityLevel;
  setQualityLevel: (level: QualityLevel) => void;
  cosmeticRenderer3d: boolean;
  setCosmeticRenderer3d: (enabled: boolean) => void;
  playerEmote: string;
  setPlayerEmote: (slug: string) => void;
}

export const useQualitySettingsStore = create<QualitySettingsState>()(
  persist(
    (set) => ({
      qualityLevel: "medium",
      setQualityLevel: (level) => set({ qualityLevel: level }),
      cosmeticRenderer3d: true,
      setCosmeticRenderer3d: (enabled) => set({ cosmeticRenderer3d: enabled }),
      playerEmote: "",
      setPlayerEmote: (slug) => set({ playerEmote: slug }),
    }),
    {
      name: "norisk-quality-settings-storage",
    },
  ),
);
