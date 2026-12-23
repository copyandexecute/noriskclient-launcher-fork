import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { cn } from "../lib/utils";
import { DESIGN_PRESETS, type DesignPreset } from "../data/design-presets";
import { useThemeStore } from "../store/useThemeStore";
import { useBackgroundEffectStore } from "../store/background-effect-store";
import { useLauncherThemeStore } from "../store/launcher-theme-store";
import { launcherBaseColor } from "./layout/LauncherBackdrop";

function PresetPreview({ accent, borderRadius }: DesignPreset) {
  const corner = borderRadius / 2;

  return (
    <svg viewBox="0 0 120 64" className="w-full" aria-hidden="true">
      <rect width="120" height="64" rx={corner} fill={launcherBaseColor(accent.value)} />
      <rect x="8" y="8" width="16" height="48" rx={corner / 2} fill={accent.value} fillOpacity="0.25" />
      <rect x="32" y="8" width="80" height="24" rx={corner} fill={accent.value} fillOpacity="0.25" />
      <rect x="32" y="40" width="48" height="16" rx={corner} fill={accent.value} />
    </svg>
  );
}

export function DesignPresetSelector({ disabled }: { disabled?: boolean }) {
  const { t } = useTranslation();
  const accentValue = useThemeStore((s) => s.accentColor.value);
  const borderRadius = useThemeStore((s) => s.borderRadius);
  const currentEffect = useBackgroundEffectStore((s) => s.currentEffect);
  const isThemeActive = useLauncherThemeStore((s) => s.getSelectedTheme() !== null);

  const isActive = (preset: DesignPreset) =>
    !isThemeActive &&
    accentValue === preset.accent.value &&
    borderRadius === preset.borderRadius &&
    currentEffect === preset.effect;

  const applyPreset = (preset: DesignPreset) => {
    const { selectTheme, setOriginalAccentColor } = useLauncherThemeStore.getState();
    selectTheme(null);
    setOriginalAccentColor(null);

    const { setAccentColor, setBorderRadius } = useThemeStore.getState();
    setAccentColor(preset.accent);
    setBorderRadius(preset.borderRadius);
    useBackgroundEffectStore.getState().setCurrentEffect(preset.effect);
  };

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
      {DESIGN_PRESETS.map((preset) => {
        const active = isActive(preset);

        return (
          <button
            key={preset.id}
            onClick={() => applyPreset(preset)}
            disabled={disabled}
            aria-pressed={active}
            className={cn(
              "relative p-3 rounded-lg border-2 transition-colors duration-200",
              active ? "border-white/60 bg-white/10" : "border-[#ffffff20] bg-black/20",
              disabled ? "opacity-40 cursor-not-allowed" : "hover:border-[#ffffff40] hover:bg-white/5 cursor-pointer",
            )}
          >
            <PresetPreview {...preset} />
            <span className={cn("block mt-2 font-minecraft text-base", active ? "text-white" : "text-white/80")}>
              {t(`settings.design_presets.${preset.id}`)}
            </span>
            {active && (
              <Icon icon="solar:check-circle-bold" className="w-5 h-5 text-white absolute top-2 right-2" />
            )}
          </button>
        );
      })}
    </div>
  );
}
