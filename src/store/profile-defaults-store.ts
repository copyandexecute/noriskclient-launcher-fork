import { create } from "zustand";
import { persist } from "zustand/middleware";

interface ProfileDefaultsState {
  preselectNoriskPack: boolean;
  setPreselectNoriskPack: (preselect: boolean) => void;
}

export const useProfileDefaultsStore = create<ProfileDefaultsState>()(
  persist(
    (set) => ({
      preselectNoriskPack: true,
      setPreselectNoriskPack: (preselect) => set({ preselectNoriskPack: preselect }),
    }),
    { name: "norisk-profile-defaults" },
  ),
);
