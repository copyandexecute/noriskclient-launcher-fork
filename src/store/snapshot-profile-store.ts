import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SnapshotProfileState {
  profileId: string | null;
  setProfileId: (profileId: string) => void;
}

export const useSnapshotProfileStore = create<SnapshotProfileState>()(
  persist(
    (set) => ({
      profileId: null,
      setProfileId: (profileId) => set({ profileId }),
    }),
    { name: "norisk-snapshot-profile" },
  ),
);
