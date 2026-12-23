import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/buttons/Button";
import { PLAIN_TEXT } from "../ui/typography";
import { toast } from "../ui/GlobalToaster";
import { createLocalServer } from "../../services/profile-service";
import { translateApiError } from "../../utils/nrc-error-translations";
import type { Profile } from "../../types/profile";

interface CreateServerModalProps {
  profile: Profile;
  onClose: () => void;
}

export const canCreateServer = (profile: Profile): boolean =>
  profile.loader === "vanilla" || profile.loader === "fabric";

export function CreateServerModal({ profile, onClose }: CreateServerModalProps) {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);

  const create = async () => {
    setCreating(true);
    try {
      const server = await createLocalServer(profile.id);
      toast.success(t("profiles.server.created", { mods: server.mods, skipped: server.client_only_mods }));
      onClose();
    } catch (error) {
      toast.error(translateApiError(error, t("profiles.server.failed")));
      setCreating(false);
    }
  };

  return (
    <Modal
      title={t("profiles.server.title", { name: profile.name })}
      titleIcon={<Icon icon="solar:server-bold" className="w-5 h-5" />}
      titleClassName={PLAIN_TEXT}
      onClose={onClose}
      width="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" className={PLAIN_TEXT} onClick={onClose} disabled={creating}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="flat"
            size="sm"
            className={PLAIN_TEXT}
            onClick={create}
            disabled={creating}
            icon={creating ? <Icon icon="svg-spinners:ring-resize" className="w-4 h-4" /> : undefined}
          >
            {creating ? t("profiles.server.creating") : t("profiles.server.create")}
          </Button>
        </div>
      }
    >
      <div className="p-6 space-y-4 font-minecraft normal-case text-sm text-white/80">
        <p>{t("profiles.server.what")}</p>
        <p>{t("profiles.server.first_start")}</p>
        <p>{t("profiles.server.again")}</p>
      </div>
    </Modal>
  );
}
