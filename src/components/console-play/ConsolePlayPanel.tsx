import { useTranslation } from "react-i18next";
import { useConsolePlay } from "../../hooks/useConsolePlay";
import { isMobile } from "../../lib/platform";
import { cn } from "../../lib/utils";
import {
  startConsolePlay,
  stopConsolePlay,
  type ConsolePlay,
  type ConsolePlayStatus,
} from "../../services/console-play-service";
import { Button } from "../ui/buttons/Button";
import { PLAIN_TEXT } from "../ui/typography";
import { ServerChoice } from "./ServerChoice";

const STATUS_COLOR: Record<ConsolePlayStatus, string> = {
  waiting: "text-white/70",
  found: "text-white",
  joining: "text-white",
  sent_on: "text-green-400",
  failed: "text-red-400",
};

export function ConsolePlayPanel() {
  const running = useConsolePlay();

  return running ? <RunningServer running={running} /> : <ServerChoice onStart={startConsolePlay} />;
}

function RunningServer({ running }: { running: ConsolePlay }) {
  const { t } = useTranslation();

  return (
    <div className={cn("flex flex-col gap-3 text-lg leading-snug", PLAIN_TEXT)}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1" role="status">
          <p className={STATUS_COLOR[running.status]}>{t(`console_play.status.${running.status}`)}</p>
          <p className="truncate text-base text-white/50">{running.address}</p>
        </div>
        <Button size="xs" variant="flat-secondary" className="shrink-0" onClick={() => void stopConsolePlay()}>
          {t("console_play.stop")}
        </Button>
      </div>
      {running.status !== "sent_on" && (
        <p className="text-base text-white/50">
          {t("console_play.hint")} {isMobile && t("console_play.hint_phone")}
        </p>
      )}
    </div>
  );
}
