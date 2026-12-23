import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { StatisticsFilter } from "../lib/play-statistics";

interface PlayStatisticsState extends StatisticsFilter {
  setPeriod: (period: StatisticsFilter["period"]) => void;
  toggleProfile: (id: string) => void;
  toggleWorld: (key: string) => void;
}

const toggled = (list: string[], entry: string) =>
  list.includes(entry) ? list.filter((other) => other !== entry) : [...list, entry];

export const usePlayStatisticsStore = create<PlayStatisticsState>()(
  persist(
    (set) => ({
      period: "all",
      excludedProfiles: [],
      excludedWorlds: [],
      setPeriod: (period) => set({ period }),
      toggleProfile: (id) => set((state) => ({ excludedProfiles: toggled(state.excludedProfiles, id) })),
      toggleWorld: (key) => set((state) => ({ excludedWorlds: toggled(state.excludedWorlds, key) })),
    }),
    { name: "norisk-play-statistics" },
  ),
);
