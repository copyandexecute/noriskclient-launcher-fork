import { useEffect } from "react";
import { switchAccountAccent } from "../lib/account-accent";
import { useLauncherThemeStore } from "../store/launcher-theme-store";
import { useMinecraftAuthStore } from "../store/minecraft-auth-store";
import { useThemeStore } from "../store/useThemeStore";

export function useAccountAccent() {
  const enabled = useThemeStore((state) => state.accentPerAccount);
  const accountId = useMinecraftAuthStore((state) => state.activeAccount?.id);

  useEffect(() => {
    if (!enabled || !accountId) return;

    const { accentColor, accountAccents, applyAccentColorToDOM } = useThemeStore.getState();
    const { originalAccentColor, setOriginalAccentColor } = useLauncherThemeStore.getState();
    if (accountAccents.ownerId === accountId) return;

    const { accents, color } = switchAccountAccent(accountAccents, accountId, originalAccentColor ?? accentColor);
    if (originalAccentColor) {
      useThemeStore.setState({ accountAccents: accents });
      setOriginalAccentColor(color);
      return;
    }
    useThemeStore.setState({ accountAccents: accents, accentColor: color });
    applyAccentColorToDOM();
  }, [enabled, accountId]);
}
