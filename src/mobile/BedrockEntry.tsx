import { toast } from "../components/ui/GlobalToaster";
import { useTranslation } from "react-i18next";
import { ServerChoice } from "../components/console-play/ServerChoice";
import { Button } from "../components/ui/buttons/Button";
import { openBedrockStorePage, startBedrock } from "../services/bedrock-service";
import { translateApiError } from "../utils/nrc-error-translations";
import { HomeEntry } from "./HomeEntry";

const orToast = (action: Promise<void>) => void action.catch((e) => toast.error(translateApiError(e)));

export function BedrockEntry() {
  const { t } = useTranslation();

  return (
    <HomeEntry title="Minecraft" icon="solar:play-bold">
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <Button size="md" variant="flat" className="flex-1" onClick={() => orToast(startBedrock())}>
            {t("bedrock.open")}
          </Button>
          <Button size="md" variant="flat-secondary" className="shrink-0" onClick={() => orToast(openBedrockStorePage())}>
            {t("bedrock.get")}
          </Button>
        </div>
        <ServerChoice onStart={startBedrock} />
      </div>
    </HomeEntry>
  );
}
