import { toast } from "react-hot-toast";

import i18n from "../i18n/i18n";
import { importSchematicsToProfile, installLocalContentToProfile } from "../services/content-service";
import { useAppDragDropStore } from "../store/appStore";
import { ContentType } from "../types/content";
import { parseErrorMessage } from "../utils/error-utils";
import { DROP_TARGET_LABELS, type DropTarget } from "./dropped-content";

type ImportTarget = DropTarget | `${ContentType}`;

interface LocalContent {
  type: ContentType;
  extension: string;
}

const LOCAL_CONTENT: Partial<Record<ImportTarget, LocalContent>> = {
  Mod: { type: ContentType.Mod, extension: "jar" },
  ResourcePack: { type: ContentType.ResourcePack, extension: "zip" },
  ShaderPack: { type: ContentType.ShaderPack, extension: "zip" },
  DataPack: { type: ContentType.DataPack, extension: "zip" },
};

export function archiveExtension(contentType: ContentType): string | undefined {
  return LOCAL_CONTENT[contentType]?.extension;
}

export async function importFiles(profileId: string, target: ImportTarget, paths: string[]): Promise<void> {
  const contentType = LOCAL_CONTENT[target]?.type;
  const itemType = i18n.t(DROP_TARGET_LABELS[target as DropTarget] ?? target);
  const id = toast.loading(i18n.t("content.toast.importing", { count: paths.length, itemType }));
  try {
    if (contentType) {
      await installLocalContentToProfile({
        profile_id: profileId,
        file_paths: paths,
        content_type: contentType,
      });
      useAppDragDropStore.getState().triggerRefresh(contentType);
    } else {
      await importSchematicsToProfile(profileId, paths);
    }
    toast.success(i18n.t("dragdrop.content_import_success", { count: paths.length, itemType }), { id });
  } catch (error) {
    toast.error(i18n.t("dragdrop.content_import_failed", { itemType, error: parseErrorMessage(error) }), { id });
  }
}
