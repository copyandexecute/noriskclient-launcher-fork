import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useConsolePlay } from "../../hooks/useConsolePlay";
import { useGlobalModal } from "../../hooks/useGlobalModal";
import { cn } from "../../lib/utils";
import { IconButton } from "../ui/buttons/IconButton";
import { Modal } from "../ui/Modal";
import { Tooltip } from "../ui/Tooltip";
import { ConsolePlayPanel } from "./ConsolePlayPanel";

const MODAL_ID = "console-play";

export function ConsolePlayButton() {
  const { t } = useTranslation();
  const { showModal, hideModal } = useGlobalModal();
  const running = useConsolePlay() !== null;
  const title = t("console_play.title");

  return (
    <Tooltip content={title}>
      <IconButton
        variant="ghost"
        size="sm"
        aria-label={title}
        icon={<Icon icon="solar:gamepad-bold" className={cn("h-5 w-5", running ? "text-green-400" : "text-white/60")} />}
        onClick={() =>
          showModal(
            MODAL_ID,
            <Modal title={title} onClose={() => hideModal(MODAL_ID)} width="sm" contentClassName="p-6">
              <ConsolePlayPanel />
            </Modal>,
          )
        }
      />
    </Tooltip>
  );
}
