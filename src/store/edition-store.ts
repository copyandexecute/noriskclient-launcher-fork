import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Edition = "java" | "bedrock";

interface EditionState {
  edition: Edition;
  setEdition: (edition: Edition) => void;
}

export const useEditionStore = create<EditionState>()(
  persist(
    (set) => ({
      edition: "java",
      setEdition: (edition) => set({ edition }),
    }),
    { name: "edition-storage" },
  ),
);
