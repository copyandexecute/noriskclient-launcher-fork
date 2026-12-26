import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useGlobalModalStore } from "../../../../hooks/useGlobalModal";
import { findHostedWorld } from "../../../../lib/hosted-world";
import { JoinWorldDialog } from "./JoinWorldDialog";

const MODAL_ID = "join-hosted-world";

export function JoinWorldButton({ content }: { content: string }) {
  const { t } = useTranslation();
  const address = findHostedWorld(content);
  if (!address) return null;

  const openDialog = () => {
    const { openModal, closeModal } = useGlobalModalStore.getState();
    openModal(MODAL_ID, <JoinWorldDialog address={address} onClose={() => closeModal(MODAL_ID)} />);
  };

  return (
    <button type="button" className="fw-btn fw-btn-ghost mt-1" onClick={openDialog}>
      <Icon icon="solar:play-bold" className="h-3.5 w-3.5" />
      {t("chat.join_world")}
    </button>
  );
}
