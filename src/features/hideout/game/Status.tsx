import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/buttons/Button";
import { LoadingSpinner } from "../../../components/ui/LoadingSpinner";
import { glassSurface } from "../../../mobile/glass";
import { useThemeStore } from "../../../store/useThemeStore";
import { type Phase, useHideoutGame } from "./store";

const ENDED: Phase[] = ["lost", "refused", "failed"];

interface StatusProps {
  onRetry(): void;
  onLeave(): void;
}

export function Status({ onRetry, onLeave }: StatusProps) {
  const { t } = useTranslation();
  const accent = useThemeStore((state) => state.accentColor.value);
  const phase = useHideoutGame((state) => state.phase);
  const reason = useHideoutGame((state) => state.reason);

  if (phase === "playing") return null;
  if (phase === "reconnecting") {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center pt-[calc(env(safe-area-inset-top)+4.5rem)]">
        <p className="themed-radius hideout-pop bg-black/70 px-4 py-2 font-minecraft text-sm normal-case text-white">
          {t("hideout.game.reconnecting")}
        </p>
      </div>
    );
  }
  if (!ENDED.includes(phase)) {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0a0b12]">
        <LoadingSpinner size="lg" shadowDepth="none" message={t("hideout.game.loading")} className="font-minecraft normal-case" />
      </div>
    );
  }
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0a0b12]/80 p-6">
      <div style={glassSurface(accent, "opaque")} className="themed-radius hideout-pop flex w-full max-w-sm flex-col gap-5 p-6 text-center">
        <p className="font-minecraft text-lg normal-case leading-snug text-white">{reason || t(`hideout.game.${phase}`)}</p>
        <div className="flex justify-center gap-3">
          <Button variant="ghost" onClick={onLeave}>
            {t("hideout.game.menu.leave")}
          </Button>
          <Button onClick={onRetry}>{t("hideout.game.retry")}</Button>
        </div>
      </div>
    </div>
  );
}
