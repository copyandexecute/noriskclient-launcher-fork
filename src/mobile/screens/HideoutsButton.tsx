import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useThemeStore } from "../../store/useThemeStore";
import { tapHaptic } from "../../lib/haptics";
import { glassSurface } from "../glass";

export function HideoutsButton({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const accent = useThemeStore((s) => s.accentColor.value);
  const open = () => {
    tapHaptic();
    onOpen();
  };
  return (
    <button
      type="button"
      onClick={open}
      className="themed-radius absolute inset-x-4 z-10 flex items-center gap-3 px-4 py-3 text-left backdrop-blur-xl active:brightness-125"
      style={{ ...glassSurface(accent, "solid"), bottom: "calc(env(safe-area-inset-bottom) + 96px)" }}
    >
      <Icon icon="solar:home-2-bold" className="h-7 w-7 shrink-0" style={{ color: accent }} />
      <span className="min-w-0 flex-1">
        <span className="block font-minecraft text-lg normal-case leading-tight text-white">{t("nav.hideouts")}</span>
        <span className="block truncate font-minecraft text-sm normal-case leading-tight text-white/60">{t("mobile.hideouts.hint")}</span>
      </span>
      <Icon icon="solar:alt-arrow-right-linear" className="h-5 w-5 shrink-0 text-white/40" />
    </button>
  );
}
