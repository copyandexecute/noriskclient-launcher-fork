import type { LocalContentItem } from "../types/profile";
import type { ModPlatform, UnifiedVersion } from "../types/unified";

const MAX_REMEMBERED_ITEMS = 2000;

export interface UpdatedItem {
  itemId: string;
  filename: string;
  source: ModPlatform;
  projectId: string;
  previousVersionId: string;
  updatedVersionId: string;
}

export interface AppliedUpdate {
  profileId: string;
  contentType: string;
  items: UpdatedItem[];
}

export interface UndoableUpdate<T> {
  update: AppliedUpdate;
  items: { item: T; updated: UpdatedItem }[];
}

type InstalledItem = Pick<LocalContentItem, "id" | "filename" | "modrinth_info" | "curseforge_info">;

function installedVersionId(item: InstalledItem, source: ModPlatform): string | null {
  const id = source === "Modrinth" ? item.modrinth_info?.version_id : item.curseforge_info?.file_id;
  return id == null ? null : String(id);
}

export function rememberUpdatedItem(item: InstalledItem, updatedFilename: string, version: UnifiedVersion): UpdatedItem[] {
  const previousVersionId = installedVersionId(item, version.source);
  if (!previousVersionId || previousVersionId === version.id) return [];
  return [{
    itemId: item.id ?? "",
    filename: updatedFilename,
    source: version.source,
    projectId: version.project_id,
    previousVersionId,
    updatedVersionId: version.id,
  }];
}

export function appendUpdate(updates: AppliedUpdate[], update: AppliedUpdate): AppliedUpdate[] {
  if (update.items.length === 0) return updates;
  let start = updates.length;
  let remembered = update.items.length;
  while (start > 0 && remembered + updates[start - 1].items.length <= MAX_REMEMBERED_ITEMS) {
    start--;
    remembered += updates[start].items.length;
  }
  return [...updates.slice(start), update];
}

export function findLastUndoable<T extends InstalledItem>(
  updates: AppliedUpdate[],
  profileId: string | undefined,
  contentType: string,
  items: T[],
): UndoableUpdate<T> | null {
  const byId = new Map(items.flatMap((item) => (item.id ? [[item.id, item] as const] : [])));
  const byFilename = new Map(items.map((item) => [item.filename, item]));

  for (let i = updates.length - 1; i >= 0; i--) {
    const update = updates[i];
    if (update.profileId !== profileId || update.contentType !== contentType) continue;
    const undoable = update.items.flatMap((updated) => {
      const item = byId.get(updated.itemId) ?? byFilename.get(updated.filename);
      return item && installedVersionId(item, updated.source) === updated.updatedVersionId ? [{ item, updated }] : [];
    });
    if (undoable.length > 0) return { update, items: undoable };
  }
  return null;
}
