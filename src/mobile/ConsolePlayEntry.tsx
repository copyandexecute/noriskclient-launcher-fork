import { useTranslation } from "react-i18next";
import { ConsolePlayPanel } from "../components/console-play/ConsolePlayPanel";
import { useConsolePlay } from "../hooks/useConsolePlay";
import { HomeEntry } from "./HomeEntry";

export function ConsolePlayEntry() {
  const { t } = useTranslation();
  const running = useConsolePlay() !== null;

  return (
    <HomeEntry title={t("console_play.title")} icon="solar:gamepad-bold" active={running}>
      <ConsolePlayPanel />
    </HomeEntry>
  );
}
