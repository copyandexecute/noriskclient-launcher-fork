import { useEffect, useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";

import { Modal } from "../../ui/Modal";
import { Button } from "../../ui/buttons/Button";
import { SearchStyleInput } from "../../ui/Input";
import { FieldLabel } from "../../ui/SegmentedControl";
import { McServerRow } from "../v3/shared/McServerRow";
import { useServerPing } from "../../../hooks/useServerPing";
import { useStreamerMode } from "../../../store/streamer-mode-store";
import { findServerPack } from "../../../services/profile-service";
import { parseErrorMessage } from "../../../utils/error-utils";
import { logError } from "../../../utils/logging-utils";

const SEARCH_DELAY_MS = 500;

type PackSearch =
  | { state: "idle" | "searching" | "missing" | "failed" }
  | { state: "found"; downloadHost: string };

interface ProfileWizardV2ServerStepProps {
  onClose: () => void;
  onBack: () => void;
  onChoose: (address: string) => Promise<void>;
}

function usePackSearch(address: string): PackSearch {
  const [search, setSearch] = useState<PackSearch>({ state: "idle" });

  useEffect(() => {
    if (!address) {
      setSearch({ state: "idle" });
      return;
    }
    let current = true;
    setSearch({ state: "searching" });
    const timer = window.setTimeout(() => {
      findServerPack(address)
        .then(
          (offer): PackSearch =>
            offer ? { state: "found", downloadHost: offer.downloadHost } : { state: "missing" },
        )
        .catch((err): PackSearch => {
          logError(`[ServerPack] Search failed: ${parseErrorMessage(err)}`);
          return { state: "failed" };
        })
        .then((result) => current && setSearch(result));
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [address]);

  return search;
}

function PackSearchResult({ search }: { search: PackSearch }) {
  const { t } = useTranslation();

  switch (search.state) {
    case "idle":
      return <p className="text-sm text-white/45">{t("profiles.server_pack.explanation")}</p>;
    case "searching":
      return (
        <p className="flex items-center gap-2 text-sm text-white/55">
          <Icon icon="svg-spinners:ring-resize" className="h-4 w-4" />
          {t("profiles.server_pack.searching")}
        </p>
      );
    case "found":
      return (
        <p className="flex items-center gap-2 text-sm text-green-400">
          <Icon icon="solar:check-circle-bold" className="h-4 w-4 flex-shrink-0" />
          {t("profiles.server_pack.found", { host: search.downloadHost })}
        </p>
      );
    case "missing":
      return (
        <div className="space-y-1 text-sm">
          <p className="text-amber-300/90">{t("profiles.server_pack.missing")}</p>
          <p className="text-white/45">{t("profiles.server_pack.missing_hint")}</p>
        </div>
      );
    case "failed":
      return <p className="text-sm text-red-400">{t("profiles.server_pack.search_failed")}</p>;
  }
}

export function ProfileWizardV2ServerStep({ onClose, onBack, onChoose }: ProfileWizardV2ServerStepProps) {
  const { t } = useTranslation();
  const streamerMode = useStreamerMode();
  const [input, setInput] = useState("");
  const [downloading, setDownloading] = useState(false);
  const address = input.trim();
  const ping = useServerPing(address);
  const search = usePackSearch(address);
  const canContinue = search.state === "found" && !downloading;

  const choose = async () => {
    if (!canContinue) return;
    setDownloading(true);
    try {
      await onChoose(address);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal
      title={t("profiles.server_pack.title")}
      onClose={onClose}
      width="md"
      footer={
        <div className="flex items-center justify-between">
          <Button
            variant="secondary"
            onClick={onBack}
            disabled={downloading}
            size="md"
            className="text-sm"
            icon={<Icon icon="solar:arrow-left-bold" className="h-5 w-5" />}
          >
            {t("profiles.wizard.back")}
          </Button>
          <Button
            variant="default"
            onClick={() => void choose()}
            disabled={!canContinue}
            size="md"
            className="min-w-[120px] text-sm"
            icon={
              <Icon
                icon={downloading ? "svg-spinners:ring-resize" : "solar:arrow-right-bold"}
                className="h-5 w-5"
              />
            }
            iconPosition="right"
          >
            {t("profiles.wizard.next")}
          </Button>
        </div>
      }
    >
      <form
        className="space-y-5 p-6 font-minecraft normal-case"
        onSubmit={(event) => {
          event.preventDefault();
          void choose();
        }}
      >
        <div className="space-y-2">
          <FieldLabel>{t("profiles.v3.servers.addressLabel")}</FieldLabel>
          <SearchStyleInput
            icon="solar:server-bold"
            value={input}
            type={streamerMode ? "password" : "text"}
            placeholder="play.example.com"
            onChange={(event) => setInput(event.target.value)}
            disabled={downloading}
            autoFocus
            className="text-sm normal-case"
          />
        </div>
        {address && (
          <McServerRow
            name={streamerMode ? t("profiles.v3.servers.defaultName") : address}
            pingState={ping}
            className="bg-black/60 p-1"
          />
        )}
        <PackSearchResult search={search} />
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
