import { toast } from "react-hot-toast";
import i18n from "../i18n/i18n";
import * as ProfileService from "../services/profile-service";
import { parseErrorMessage } from "./error-utils";

export async function createProfileShortcut(profileId: string): Promise<void> {
  try {
    await ProfileService.createProfileShortcut(profileId);
    toast.success(i18n.t("profiles.createShortcutSuccess"));
  } catch (err) {
    toast.error(i18n.t("profiles.createShortcutError", { error: parseErrorMessage(err) }));
  }
}
