import type { SyncPack, SyncPackModEntry, SyncTarget } from "../types/syncPacks";

export interface SyncPackContent {
  targets: SyncTarget[];
  mods: SyncPackModEntry[];
  jars: string[];
}

export function searchPackContent(
  pack: Pick<SyncPack, "targets" | "mods">,
  jars: string[],
  query: string,
): SyncPackContent {
  const needle = query.trim().toLowerCase();
  if (!needle) return { targets: pack.targets, mods: pack.mods, jars };

  const matches = (name: string) => name.toLowerCase().includes(needle);
  return {
    targets: pack.targets.filter((target) => matches(target.path)),
    mods: pack.mods.filter((entry) => matches(entry.display_name ?? entry.id)),
    jars: jars.filter(matches),
  };
}
