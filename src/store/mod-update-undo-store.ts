import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { UpdatedMod } from "../lib/mod-update-undo";

const MAX_PROFILES = 50;

interface ModUpdateUndoState {
  lastUpdates: { profileId: string; mods: UpdatedMod[] }[];
  setLastUpdate: (profileId: string, mods: UpdatedMod[]) => void;
}

export const useModUpdateUndoStore = create<ModUpdateUndoState>()(
  persist(
    (set) => ({
      lastUpdates: [],
      setLastUpdate: (profileId, mods) =>
        set((state) => {
          const others = state.lastUpdates.filter((entry) => entry.profileId !== profileId);
          return { lastUpdates: mods.length > 0 ? [{ profileId, mods }, ...others].slice(0, MAX_PROFILES) : others };
        }),
    }),
    { name: "norisk-mod-update-undo" },
  ),
);
