import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import type { MissingPackFiles } from "../../lib/launch-failure";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/buttons/Button";

interface PackFilesMissingModalProps extends MissingPackFiles {
  onClose: () => void;
  onRetry: () => void;
}

export function PackFilesMissingModal({ files, reason, onClose, onRetry }: PackFilesMissingModalProps) {
  const { t } = useTranslation();

  return (
    <Modal
      title={t("launch.pack_files_missing.headline")}
      titleIcon={<Icon icon="solar:cloud-cross-bold" className="w-5 h-5" />}
      onClose={onClose}
      width="sm"
    >
      <div className="p-6 flex flex-col items-center text-center">
        <p className="text-sm font-minecraft text-white/70 leading-relaxed">
          {t("launch.pack_files_missing.description")}
        </p>

        <div className="mt-4 w-full max-h-40 overflow-y-auto custom-scrollbar font-minecraft break-words">
          <p className="text-sm text-white">{files}</p>
          <p className="mt-2 text-xs text-white/40">{reason}</p>
        </div>

        <Button
          onClick={onRetry}
          variant="default"
          size="md"
          widthClassName="w-full"
          className="mt-6"
          icon={<Icon icon="solar:refresh-bold" className="w-5 h-5" />}
        >
          {t("common.try_again")}
        </Button>

        <button
          onClick={onClose}
          className="mt-3 text-xs font-minecraft text-white/40 hover:text-white/75 transition-colors"
        >
          {t("common.close")}
        </button>
      </div>
    </Modal>
  );
}
