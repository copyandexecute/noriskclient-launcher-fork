import { useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { ConsolePlayPanel } from "../components/console-play/ConsolePlayPanel";
import { useConsolePlay } from "../hooks/useConsolePlay";
import { cn } from "../lib/utils";
import { useThemeStore } from "../store/useThemeStore";
import { glassSurface } from "./glass";
import { MobileSheet } from "./MobileSheet";

export function ConsolePlayEntry() {
  const { t } = useTranslation();
  const accent = useThemeStore((s) => s.accentColor.value);
  const running = useConsolePlay() !== null;
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="themed-radius flex items-center gap-2 px-4 py-2 font-minecraft text-base normal-case text-white backdrop-blur-xl active:brightness-125"
        style={glassSurface(accent)}
      >
        <Icon icon="solar:gamepad-bold" className={cn("h-5 w-5", running && "text-green-400")} />
        {t("console_play.title")}
      </button>
      {open && (
        <MobileSheet title={t("console_play.title")} onClose={() => setOpen(false)}>
          <div className="pb-3 pt-1">
            <ConsolePlayPanel />
          </div>
        </MobileSheet>
      )}
    </>
  );
}
