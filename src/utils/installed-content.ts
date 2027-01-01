import { getLocalContent, isContentInstalled } from "../services/profile-service";
import type { UninstallContentPayload } from "../types/content";

export async function findInstalledContent(
  profileId: string,
  projectId: string,
  projectType: string,
): Promise<UninstallContentPayload | null> {
  const status = await isContentInstalled({
    profile_id: profileId,
    project_id: projectId,
    project_type: projectType,
  });
  const found = status.found_item_details;
  if (!found) return null;

  const items = await getLocalContent({
    profile_id: profileId,
    content_type: found.item_type,
    calculate_hashes: true,
    fetch_modrinth_data: false,
  });
  const item = items.find(({ id, filename }) =>
    found.item_id ? id === found.item_id : filename === found.file_name,
  );
  if (!item?.sha1_hash) return null;
  return { profile_id: profileId, sha1_hash: item.sha1_hash, content_type: found.item_type };
}
