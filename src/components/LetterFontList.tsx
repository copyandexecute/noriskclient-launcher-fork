import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import type { LetterFont } from "../lib/letter-fonts";
import { useFontStore } from "../store/font-store";
import { AccentButton } from "./ui/AccentButton";
import { Combobox } from "./ui/Combobox";

interface LetterFontListProps {
  fonts: string[];
  disabled?: boolean;
}

export function LetterFontList({ fonts, disabled }: LetterFontListProps) {
  const { t } = useTranslation();
  const { letterFonts, setLetterFonts } = useFontStore();

  const update = (index: number, change: Partial<LetterFont>) =>
    setLetterFonts(letterFonts.map((entry, i) => (i === index ? { ...entry, ...change } : entry)));

  return (
    <div className="flex flex-col gap-2 max-w-md">
      <div>
        <div className="text-base text-white">{t("settings.font.letters.title")}</div>
        <div className="text-xs text-white/40 font-minecraft">{t("settings.font.letters.description")}</div>
      </div>

      {letterFonts.map(({ letters, family }, index) => {
        const previewStyle = family ? { fontFamily: `"${family}", sans-serif` } : undefined;
        return (
          <div key={index} className="flex items-center gap-2">
            <input
              type="text"
              value={letters}
              onChange={(e) => update(index, { letters: e.target.value })}
              disabled={disabled}
              placeholder={t("settings.font.letters.placeholder")}
              aria-label={t("settings.font.letters.placeholder")}
              spellCheck={false}
              className="w-32 rounded-lg border-2 border-[#ffffff20] bg-black/40 px-3 py-2 text-base text-white placeholder:text-white/30 outline-none focus:border-white/40 disabled:opacity-40"
              style={previewStyle}
            />
            <Combobox
              value={family}
              onChange={(next) => update(index, { family: next })}
              options={fonts}
              disabled={disabled}
              allowClear
              placeholder={t("settings.font.custom_placeholder")}
              inputStyle={previewStyle}
              optionStyle={(font) => ({ fontFamily: `"${font}", sans-serif` })}
              className="flex-1 min-w-0"
            />
            <button
              type="button"
              onClick={() => setLetterFonts(letterFonts.filter((_, i) => i !== index))}
              disabled={disabled}
              className="text-white/50 hover:text-white disabled:opacity-40"
              aria-label={t("settings.font.letters.remove")}
            >
              <Icon icon="solar:trash-bin-trash-bold" className="w-5 h-5" />
            </button>
          </div>
        );
      })}

      <AccentButton
        className="w-auto self-start"
        icon="solar:add-circle-bold"
        disabled={disabled}
        onClick={() => setLetterFonts([...letterFonts, { letters: "", family: "" }])}
      >
        {t("settings.font.letters.add")}
      </AccentButton>
    </div>
  );
}
