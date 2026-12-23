import { create } from "zustand";
import { persist } from "zustand/middleware";
import { appendUpdate, type AppliedUpdate, type UpdatedItem } from "../lib/mod-update-undo";

interface ModUpdateUndoState {
  updates: AppliedUpdate[];
  addUpdate: (update: AppliedUpdate) => void;
  keepOnly: (update: AppliedUpdate, items: UpdatedItem[]) => void;
}

export const useModUpdateUndoStore = create<ModUpdateUndoState>()(
  persist(
    (set) => ({
      updates: [],
      addUpdate: (update) => set((state) => ({ updates: appendUpdate(state.updates, update) })),
      keepOnly: (update, items) =>
        set((state) => ({
          updates: state.updates
            .map((entry) => (entry === update ? { ...entry, items } : entry))
            .filter((entry) => entry.items.length > 0),
        })),
    }),
    { name: "norisk-mod-update-undo" },
  ),
);
