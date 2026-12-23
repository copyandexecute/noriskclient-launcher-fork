import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useThemeStore } from "../../store/useThemeStore";

export const MAX_THEMES_PER_CAPE = 3;

const UNKNOWN_THEME_ICON = "mdi:tag";

const THEME_ICONS: Record<string, string> = {
  animals: "mdi:paw",
  vehicles: "mdi:car",
  nature: "mdi:leaf",
  space: "mdi:rocket-launch",
  gaming: "mdi:gamepad-variant",
  anime: "mdi:emoticon-kiss",
  sports: "mdi:soccer",
  music: "mdi:music",
  food: "mdi:pizza",
  fantasy: "mdi:castle",
  holidays: "mdi:gift",
  patterns: "mdi:texture",
};

interface CapeThemeChipsProps {
  themes: string[];
  selected: string[];
  onToggle: (theme: string) => void;
  max?: number;
  disabled?: boolean;
  className?: string;
}

export function CapeThemeChips({ themes, selected, onToggle, max, disabled = false, className = "" }: CapeThemeChipsProps) {
  const { t } = useTranslation();
  const accentColor = useThemeStore((state) => state.accentColor);
  const isFull = max !== undefined && selected.length >= max;

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {themes.map((theme) => {
        const isSelected = selected.includes(theme);
        return (
          <button
            key={theme}
            type="button"
            aria-pressed={isSelected}
            disabled={disabled || (isFull && !isSelected)}
            onClick={() => onToggle(theme)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-minecraft text-sm transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${
              isSelected ? "text-white" : "text-white/70 bg-black/30 hover:bg-black/40 border-white/10 hover:border-white/20"
            }`}
            style={isSelected ? { backgroundColor: `${accentColor.value}20`, borderColor: accentColor.value } : undefined}
          >
            <Icon icon={THEME_ICONS[theme] ?? UNKNOWN_THEME_ICON} className="w-4 h-4" />
            <span>{t(`capes.themes.${theme}`, { defaultValue: theme })}</span>
          </button>
        );
      })}
    </div>
  );
}

export const toggleTheme = (selected: string[], theme: string): string[] =>
  selected.includes(theme) ? selected.filter((other) => other !== theme) : [...selected, theme];
