import { useTranslation } from "react-i18next";
import { LoadingSpinner } from "../../../components/ui/LoadingSpinner";
import { type Phase, useHideoutGame } from "./store";

const ENDED: Phase[] = ["lost", "refused", "failed"];
const BUTTON = "no-radius px-4 py-2.5 font-minecraft text-base normal-case";

interface StatusProps {
  onRetry(): void;
  onLeave(): void;
}

export function Status({ onRetry, onLeave }: StatusProps) {
  const { t } = useTranslation();
  const phase = useHideoutGame((state) => state.phase);
  const reason = useHideoutGame((state) => state.reason);

  if (phase === "playing") return null;
  if (phase === "reconnecting") {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center pt-[calc(env(safe-area-inset-top)+4.5rem)]">
        <p className="hideout-panel hideout-pop px-4 py-2 font-minecraft text-sm normal-case text-white">
          {t("hideout.game.reconnecting")}
        </p>
      </div>
    );
  }
  if (!ENDED.includes(phase)) {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#07080d]">
        <LoadingSpinner size="lg" shadowDepth="none" message={t("hideout.game.loading")} className="font-minecraft normal-case" />
      </div>
    );
  }
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#07080d]/80 p-6">
      <div className="hideout-panel hideout-pop flex w-full max-w-sm flex-col gap-5 p-6 text-center">
        <p className="font-minecraft text-lg normal-case leading-snug text-white">{reason || t(`hideout.game.${phase}`)}</p>
        <div className="flex justify-center gap-3">
          <button type="button" onClick={onLeave} className={`${BUTTON} bg-white/10 text-white`}>
            {t("hideout.game.menu.leave")}
          </button>
          <button type="button" onClick={onRetry} className={`${BUTTON} bg-[var(--accent)] text-white`}>
            {t("hideout.game.retry")}
          </button>
        </div>
      </div>
    </div>
  );
}
