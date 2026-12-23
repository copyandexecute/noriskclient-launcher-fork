import { FONT_PRESETS } from "../config/fonts";
import { decodeDesign, encodeDesign, type LauncherDesign } from "../lib/design-code";
import { BACKGROUND_EFFECTS, useBackgroundEffectStore } from "../store/background-effect-store";
import { CUSTOM_FONT_ID, useFontStore } from "../store/font-store";
import { useLauncherThemeStore } from "../store/launcher-theme-store";
import { ACCENT_COLORS, useThemeStore } from "../store/useThemeStore";

export function currentDesignCode(): string {
  const { accentColor, borderRadius } = useThemeStore.getState();
  const { fontId } = useFontStore.getState();
  return encodeDesign({
    accent: accentColor.value,
    borderRadius,
    effect: useBackgroundEffectStore.getState().currentEffect,
    font: fontId === CUSTOM_FONT_ID ? null : fontId,
  });
}

export const readDesignCode = (code: string): LauncherDesign | null =>
  decodeDesign(code, Object.values(BACKGROUND_EFFECTS), Object.keys(FONT_PRESETS));

export function applyDesign({ accent, borderRadius, effect, font }: LauncherDesign): void {
  const themes = useLauncherThemeStore.getState();
  themes.setOriginalAccentColor(null);
  themes.selectTheme(null);

  const theme = useThemeStore.getState();
  const preset = Object.values(ACCENT_COLORS).find((color) => color.value.toLowerCase() === accent);
  if (preset) theme.setAccentColor(preset);
  else theme.setCustomAccentColor(accent);
  theme.setBorderRadius(borderRadius);

  useBackgroundEffectStore.getState().setCurrentEffect(effect);
  if (font) useFontStore.getState().setFont(font);
}
