import { useTranslation } from "react-i18next";
import { CAPE_TAGS, capeTagLabelKey, type CapeTag } from "../../lib/cape-tags";
import { useThemeStore } from "../../store/useThemeStore";

interface CapeTagChipsProps {
  selected: CapeTag[];
  onToggle: (tag: CapeTag) => void;
  isDisabled?: (tag: CapeTag) => boolean;
  className?: string;
}

export function CapeTagChips({ selected, onToggle, isDisabled, className = "" }: CapeTagChipsProps) {
  const { t } = useTranslation();
  const accentColor = useThemeStore((state) => state.accentColor);

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {CAPE_TAGS.map((tag) => {
        const active = selected.includes(tag);
        return (
          <button
            key={tag}
            type="button"
            aria-pressed={active}
            disabled={isDisabled?.(tag)}
            onClick={() => onToggle(tag)}
            className={`px-3 py-1 rounded-lg border font-smallcaps text-sm lowercase transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed ${
              active
                ? "text-white"
                : "text-white/70 bg-black/30 hover:bg-black/40 border-white/10 hover:border-white/20"
            }`}
            style={active ? { backgroundColor: `${accentColor.value}20`, borderColor: accentColor.value } : undefined}
          >
            {t(capeTagLabelKey(tag))}
          </button>
        );
      })}
    </div>
  );
}
