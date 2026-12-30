import { useEffect, useState } from "react";
import { Icon } from "@iconify/react";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { useGlobalModal } from "../../hooks/useGlobalModal";
import { useWindowFocus } from "../../hooks/useWindowFocus";
import { isBedrockInstalled, openBedrockStorePage, startBedrock } from "../../services/bedrock-service";
import { translateApiError } from "../../utils/nrc-error-translations";
import { ServerChoice } from "../console-play/ServerChoice";
import { Button } from "../ui/buttons/Button";
import { IconButton } from "../ui/buttons/IconButton";
import { Modal } from "../ui/Modal";

const MODAL_ID = "bedrock-server";
const STARTING_MS = 5000;

export function BedrockLaunchButton() {
  const { t } = useTranslation();
  const { showModal, hideModal } = useGlobalModal();
  const focused = useWindowFocus();
  const { data: installed } = useAsyncResource(isBedrockInstalled, [focused], true);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!starting) return;
    const timer = window.setTimeout(() => setStarting(false), STARTING_MS);
    return () => window.clearTimeout(timer);
  }, [starting]);

  const start = async (server?: string) => {
    await startBedrock(server);
    setStarting(true);
  };

  const press = () => {
    const pressed = installed ? start() : openBedrockStorePage();
    pressed.catch((e) => toast.error(translateApiError(e)));
  };

  const chooseServer = () =>
    showModal(
      MODAL_ID,
      <Modal title={t("bedrock.join_server")} onClose={() => hideModal(MODAL_ID)} width="sm" contentClassName="p-6">
        <ServerChoice onStart={(server) => start(server).then(() => hideModal(MODAL_ID))} />
      </Modal>,
    );

  return (
    <div className="launch-split flex items-center">
      <Button onClick={press} disabled={starting} size="xl" variant="3d" className="w-80" heightClassName="h-20">
        <span className="flex -translate-y-[5px] flex-col items-center leading-none">
          <span className="text-3xl">{installed ? "Launch" : t("bedrock.get")}</span>
          <span className="font-minecraft text-xs normal-case tracking-normal opacity-85">
            {starting ? t("launch.launching") : "Minecraft Bedrock"}
          </span>
        </span>
      </Button>
      {installed && (
        <IconButton
          onClick={chooseServer}
          disabled={starting}
          size="xl"
          className="h-20"
          variant="3d"
          icon={<Icon icon="solar:server-bold" width="24" height="24" />}
          aria-label={t("bedrock.join_server")}
        />
      )}
    </div>
  );
}
