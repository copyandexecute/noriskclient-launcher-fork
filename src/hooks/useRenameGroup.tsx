import { useState } from "react";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { RenameModal } from "../components/ui/RenameModal";
import { renameProfileGroup } from "../services/profile-service";
import { useProfileStore } from "../store/profile-store";
import { useThemeStore } from "../store/useThemeStore";
import { parseErrorMessage } from "../utils/error-utils";

const KNOWN_ERRORS = ["GROUP_NAME_UNAVAILABLE", "GROUP_IN_USE"];

export function useRenameGroup(isNameTaken: (name: string) => boolean) {
  const { t } = useTranslation();
  const [group, setGroup] = useState<string | null>(null);

  const describeError = (error: unknown): string => {
    const message = parseErrorMessage(error);
    const known = KNOWN_ERRORS.find((code) => message.includes(code));
    return known
      ? t(`profiles.renameGroup.error.${known}`)
      : t("profiles.renameGroup.error.other", { error: message });
  };

  const validate = (name: string): string | undefined =>
    name.toLowerCase() !== group && isNameTaken(name)
      ? t("profiles.renameGroup.error.GROUP_NAME_UNAVAILABLE")
      : undefined;

  const rename = async (from: string, to: string): Promise<boolean> => {
    try {
      await renameProfileGroup(from, to);
    } catch (error) {
      toast.error(describeError(error));
      return false;
    }
    await useProfileStore.getState().fetchProfiles();
    const { profilesTabActiveGroup, setProfilesTabActiveGroup } = useThemeStore.getState();
    if (profilesTabActiveGroup === from) setProfilesTabActiveGroup(to.toLowerCase());
    toast.success(t("profiles.renameGroup.success", { name: to }));
    return true;
  };

  const renameDialog = group !== null && (
    <RenameModal
      title={t("profiles.renameGroup.title")}
      label={t("profiles.renameGroup.label")}
      currentName={group}
      validate={validate}
      onClose={() => setGroup(null)}
      onConfirm={(name) => rename(group, name)}
    />
  );

  return { requestRename: setGroup, renameDialog };
}
