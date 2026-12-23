import { useEffect } from "react";
import { useThemeStore } from "../store/useThemeStore";
import { useFontStore } from "../store/font-store";
import { useAccountAccent } from "../hooks/useAccountAccent";
import { useLauncherTheme } from "../hooks/useLauncherTheme";

export function ThemeInitializer() {
  const applyAccentColorToDOM = useThemeStore(
    (state) => state.applyAccentColorToDOM,
  );
  const applyBorderRadiusToDOM = useThemeStore(
    (state) => state.applyBorderRadiusToDOM,
  );
  const applyFontToDOM = useFontStore((state) => state.applyFontToDOM);
  useAccountAccent();
  useLauncherTheme();

  useEffect(() => {
    applyAccentColorToDOM();
    applyBorderRadiusToDOM();
    applyFontToDOM();
  }, [applyAccentColorToDOM, applyBorderRadiusToDOM, applyFontToDOM]);

  return null;
}
