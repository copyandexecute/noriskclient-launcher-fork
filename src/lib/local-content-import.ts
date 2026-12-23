import { toast } from "react-hot-toast";

import i18n from "../i18n/i18n";
import { installLocalContentToProfile } from "../services/content-service";
import { useAppDragDropStore } from "../store/appStore";
import { ContentType } from "../types/content";
import { parseErrorMessage } from "../utils/error-utils";

const ARCHIVE_EXTENSIONS: Partial<Record<ContentType, string>> = {
  [ContentType.Mod]: "jar",
  [ContentType.ResourcePack]: "zip",
  [ContentType.ShaderPack]: "zip",
  [ContentType.DataPack]: "zip",
};

export function archiveExtension(contentType: ContentType | null): string | undefined {
  return contentType ? ARCHIVE_EXTENSIONS[contentType] : undefined;
}

export function acceptedContentExtensions(contentType: ContentType | null): string[] | undefined {
  const extension = archiveExtension(contentType);
  return extension ? [`.${extension}`, `.${extension}.disabled`] : undefined;
}

export async function importLocalContent(
  profileId: string,
  contentType: ContentType,
  filePaths: string[],
  itemType: string,
): Promise<void> {
  const toastId = toast.loading(i18n.t("content.toast.importing", { count: filePaths.length, itemType }));
  try {
    await installLocalContentToProfile({
      profile_id: profileId,
      file_paths: filePaths,
      content_type: contentType,
    });
    toast.success(i18n.t("dragdrop.content_import_success", { count: filePaths.length, itemType }), { id: toastId });
    useAppDragDropStore.getState().triggerRefresh(contentType);
  } catch (error) {
    toast.error(i18n.t("dragdrop.content_import_failed", { itemType, error: parseErrorMessage(error) }), { id: toastId });
  }
}
