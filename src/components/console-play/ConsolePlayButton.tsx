import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useConsolePlay } from "../../hooks/useConsolePlay";
import { useGlobalModal } from "../../hooks/useGlobalModal";
import { Button } from "../ui/buttons/Button";
import { ConsolePlayDialog } from "./ConsolePlayDialog";

const MODAL_ID = "console-play";

export function ConsolePlayButton() {
  const { t } = useTranslation();
  const { showModal, hideModal } = useGlobalModal();
  const running = useConsolePlay() !== null;

  return (
    <Button
      variant={running ? "success" : "flat"}
      size="xs"
      icon={<Icon icon="solar:gamepad-bold" className="h-4 w-4" />}
      onClick={() => showModal(MODAL_ID, <ConsolePlayDialog onClose={() => hideModal(MODAL_ID)} />)}
    >
      {t(running ? "console_play.running" : "console_play.title")}
    </Button>
  );
}
