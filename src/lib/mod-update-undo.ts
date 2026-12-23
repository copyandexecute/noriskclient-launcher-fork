import type { LocalContentItem } from "../types/profile";
import type { ModPlatform, UnifiedVersion } from "../types/unified";

export interface UpdatedMod {
  modId: string | null;
  filename: string;
  source: ModPlatform;
  projectId: string;
  previousVersionId: string;
  updatedVersionId: string;
}

type ModItem = Pick<LocalContentItem, "id" | "filename" | "modrinth_info" | "curseforge_info">;

const installedVersionId = (item: ModItem, source: ModPlatform): string | null =>
  (source === "Modrinth" ? item.modrinth_info?.version_id : item.curseforge_info?.file_id) ?? null;

export function rememberUpdate(item: ModItem, updatedFilename: string, version: UnifiedVersion): UpdatedMod | null {
  const previousVersionId = installedVersionId(item, version.source);
  if (!previousVersionId || previousVersionId === version.id) return null;
  return {
    modId: item.id ?? null,
    filename: updatedFilename,
    source: version.source,
    projectId: version.project_id,
    previousVersionId,
    updatedVersionId: version.id,
  };
}

export function findUndoable<T extends ModItem>(updated: UpdatedMod[], items: T[]): { item: T; mod: UpdatedMod }[] {
  if (updated.length === 0) return [];
  return items.flatMap((item) => {
    const mod = updated.find((entry) => (entry.modId ? entry.modId === item.id : entry.filename === item.filename));
    return mod && installedVersionId(item, mod.source) === mod.updatedVersionId ? [{ item, mod }] : [];
  });
}
