import { useEffect, useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { useGlobalModal } from "../../hooks/useGlobalModal";
import i18n from "../../i18n/i18n";
import { crashLogChoices } from "../../lib/last-crash";
import { uploadLog } from "../../services/log-service";
import { checkCrashLog, getLastCrash } from "../../services/process-service";
import type { CrashLogFile } from "../../types/crash-analysis";
import type { ProcessMetadata } from "../../types/processState";
import type { Profile } from "../../types/profile";
import { parseErrorMessage } from "../../utils/error-utils";
import { formatRelativeTime } from "../../utils/format-relative-time";
import { logError } from "../../utils/logging-utils";
import { EmptyStateV3 } from "../profiles/v3/shared/EmptyStateV3";
import { showShareSuccess } from "../share/share-toast";
import { Modal } from "../ui/Modal";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Button } from "../ui/buttons/Button";
import { CrashAnalysisModal } from "./CrashAnalysisModal";

interface LastCrashModalProps {
  profile: Profile;
  onClose: () => void;
}

export function LastCrashModal({ profile, onClose }: LastCrashModalProps) {
  const { t } = useTranslation();
  const { showModal, hideModal } = useGlobalModal();
  const [choices, setChoices] = useState<CrashLogFile[] | null>(null);
  const [metadata, setMetadata] = useState<ProcessMetadata | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const selected = choices?.find((choice) => choice.name === selectedName) ?? choices?.[0];

  useEffect(() => {
    let active = true;
    getLastCrash(profile.id)
      .then((crash) => {
        if (!active) return;
        setMetadata(crash.metadata);
        setChoices(crashLogChoices(crash));
      })
      .catch((error) => {
        logError(`Could not read the last crash of ${profile.id}: ${parseErrorMessage(error)}`);
        if (!active) return;
        toast.error(parseErrorMessage(error));
        setChoices([]);
      });
    return () => {
      active = false;
    };
  }, [profile.id]);

  const analyze = async (file: CrashLogFile) => {
    try {
      setStatus(t("profiles.v3.logs.uploading"));
      const url = await uploadLog(file.content, file.name);
      setStatus(t("crash_modal.toast.analyzing"));
      const result = await checkCrashLog({ mcLogsUrl: url, metadata, locale: i18n.language }).catch((error) => {
        logError(`Crash analysis failed, falling back to log link: ${parseErrorMessage(error)}`);
        return null;
      });
      if (!result) {
        toast.error(t("crash_modal.toast.analyze_failed"));
        await showShareSuccess(url);
        return;
      }
      onClose();
      showModal(
        "crash-analysis",
        <CrashAnalysisModal
          result={result}
          logUrl={url}
          profileId={profile.id}
          onClose={() => hideModal("crash-analysis")}
        />,
      );
    } catch (error) {
      toast.error(parseErrorMessage(error));
    } finally {
      setStatus(null);
    }
  };

  const busyText = status ?? (choices ? null : t("common.loading"));

  return (
    <Modal
      title={t("last_crash.title")}
      titleIcon={<Icon icon="solar:shield-warning-bold" className="w-7 h-7 text-amber-300" />}
      titleSubtitle={<p className="text-xs font-minecraft text-gray-400">{profile.name}</p>}
      onClose={() => !status && onClose()}
      width="md"
      footer={
        <Button
          onClick={() => selected && analyze(selected)}
          variant="secondary"
          icon={<Icon icon="solar:shield-check-bold" className="w-5 h-5" />}
          disabled={!selected || !!status}
          className="w-full justify-center whitespace-nowrap"
        >
          {t("crash_modal.button.analyze")}
        </Button>
      }
    >
      <div className="p-6 space-y-4 text-white">
        {busyText ? (
          <div className="flex flex-col items-center justify-center gap-4 py-10">
            <Icon icon="solar:shield-check-bold" className="w-12 h-12 text-amber-300 animate-pulse" />
            <p className="text-lg font-minecraft text-gray-200">{busyText}</p>
          </div>
        ) : !selected ? (
          <EmptyStateV3
            icon="solar:clipboard-text-bold-duotone"
            title={t("profiles.v3.logs.emptyFiles")}
            hint={t("profiles.v3.logs.emptyFilesHint")}
          />
        ) : (
          <>
            {choices && choices.length > 1 && (
              <SegmentedControl
                stretch
                ariaLabel={t("last_crash.title")}
                options={choices.map(({ name }) => ({
                  value: name,
                  label: name === "latest.log" ? t("last_crash.log") : t("last_crash.report"),
                }))}
                value={selected.name}
                onChange={setSelectedName}
              />
            )}
            <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-black/20 p-4 font-minecraft">
              <Icon icon="solar:file-text-bold" className="w-6 h-6 shrink-0 text-white/50" />
              <div className="min-w-0">
                <p className="truncate text-base">{selected.name}</p>
                <p className="text-sm text-white/50">{formatRelativeTime(selected.modified)}</p>
              </div>
            </div>
            <p className="text-sm font-minecraft text-gray-400">{t("crash_modal.upload_notice")}</p>
          </>
        )}
      </div>
    </Modal>
  );
}
