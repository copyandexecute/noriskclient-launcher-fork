import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_FONT_ID, FONT_PRESETS } from "../config/fonts";
import { LETTER_FONT_FAMILY, letterFontFaces, type LetterFont } from "../lib/letter-fonts";

export const CUSTOM_FONT_ID = "custom";

let activeLetterFaces: FontFace[] = [];

function replaceLetterFaces(letterFonts: LetterFont[]): boolean {
  activeLetterFaces.forEach((face) => document.fonts.delete(face));
  activeLetterFaces = letterFontFaces(letterFonts).map(
    ({ source, unicodeRange }) => new FontFace(LETTER_FONT_FAMILY, source, { unicodeRange }),
  );
  activeLetterFaces.forEach((face) => document.fonts.add(face));
  return activeLetterFaces.length > 0;
}

interface FontState {
  fontId: string;
  customFamily: string;
  letterFonts: LetterFont[];
  setFont: (id: string) => void;
  setCustomFamily: (name: string) => void;
  setLetterFonts: (letterFonts: LetterFont[]) => void;
  applyFontToDOM: () => void;
}

export const useFontStore = create<FontState>()(
  persist(
    (set, get) => ({
      fontId: DEFAULT_FONT_ID,
      customFamily: "",
      letterFonts: [],

      setFont: (id: string) => {
        const nextId = id === CUSTOM_FONT_ID || FONT_PRESETS[id] ? id : DEFAULT_FONT_ID;
        set({ fontId: nextId });
        get().applyFontToDOM();

        void import("../services/analytics-service").then(({ trackEvent }) => {
          trackEvent("font_changed", { font: nextId }).catch(console.error);
        });
      },

      setCustomFamily: (name: string) => {
        set({ customFamily: name });
        if (get().fontId === CUSTOM_FONT_ID) get().applyFontToDOM();
      },

      setLetterFonts: (letterFonts: LetterFont[]) => {
        set({ letterFonts });
        get().applyFontToDOM();
      },

      applyFontToDOM: () => {
        const { fontId, customFamily, letterFonts } = get();
        const root = document.documentElement.style;
        const letters = replaceLetterFaces(letterFonts) ? `"${LETTER_FONT_FAMILY}", ` : "";

        if (fontId === CUSTOM_FONT_ID && customFamily.trim()) {
          const family = `${letters}"${customFamily.trim()}", sans-serif`;
          root.setProperty("--font-smallcaps", family);
          root.setProperty("--font-minecraft", family);
          return;
        }

        const preset = FONT_PRESETS[fontId] ?? FONT_PRESETS[DEFAULT_FONT_ID];
        root.setProperty("--font-smallcaps", letters + preset.smallcaps);
        root.setProperty("--font-minecraft", letters + preset.minecraft);
      },
    }),
    {
      name: "norisk-font-storage",
      onRehydrateStorage: () => (state) => {
        state?.applyFontToDOM();
      },
    },
  ),
);
