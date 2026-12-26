import { PackFilesMissingModal } from "../components/modals/PackFilesMissingModal";
import { useGlobalModalStore } from "../hooks/useGlobalModal";
import { useLaunchStateStore } from "../store/launch-state-store";
import { missingPackFiles } from "./launch-failure";

export function openPackFilesMissingPrompt(profileId: string, eventMessage: string): boolean {
  const missing = missingPackFiles(eventMessage);
  if (!missing) return false;

  const modalId = `pack-files-missing-${profileId}`;
  const { openModal, closeModal } = useGlobalModalStore.getState();
  openModal(
    modalId,
    <PackFilesMissingModal
      {...missing}
      onClose={() => closeModal(modalId)}
      onRetry={() => {
        closeModal(modalId);
        useLaunchStateStore.getState().getProfileState(profileId).retryLaunch?.();
      }}
    />,
  );
  return true;
}
