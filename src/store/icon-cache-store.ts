import { create } from "zustand";
import type { NoriskModJarInfo } from "../lib/norisk-mods";

const MAX_ARCHIVE_ICONS = 500;
const MAX_NORISK_MOD_JARS = 200;

function mergeWithinLimit<T>(current: Record<string, T>, patch: Record<string, T>, limit: number): Record<string, T> {
  const merged = { ...current, ...patch };
  let overflow = Object.keys(merged).length - limit;
  for (const key of Object.keys(merged)) {
    if (overflow <= 0) break;
    if (key in patch) continue;
    delete merged[key];
    overflow--;
  }
  return merged;
}

interface IconCacheState {
  modrinthIcons: Record<string, string | null>;
  curseforgeIcons: Record<string, string | null>;
  archiveIcons: Record<string, string | null>;
  noriskModJars: Record<string, NoriskModJarInfo | null>;

  mergeModrinthIcons: (patch: Record<string, string | null>) => void;
  mergeCurseforgeIcons: (patch: Record<string, string | null>) => void;
  mergeArchiveIcons: (patch: Record<string, string | null>) => void;
  mergeNoriskModJars: (patch: Record<string, NoriskModJarInfo | null>) => void;
}

export const useIconCacheStore = create<IconCacheState>((set) => ({
  modrinthIcons: {},
  curseforgeIcons: {},
  archiveIcons: {},
  noriskModJars: {},

  mergeModrinthIcons: (patch) =>
    set((state) => ({ modrinthIcons: { ...state.modrinthIcons, ...patch } })),

  mergeCurseforgeIcons: (patch) =>
    set((state) => ({ curseforgeIcons: { ...state.curseforgeIcons, ...patch } })),

  mergeArchiveIcons: (patch) =>
    set((state) => ({ archiveIcons: mergeWithinLimit(state.archiveIcons, patch, MAX_ARCHIVE_ICONS) })),

  mergeNoriskModJars: (patch) =>
    set((state) => ({ noriskModJars: mergeWithinLimit(state.noriskModJars, patch, MAX_NORISK_MOD_JARS) })),
}));

export function archiveIconKey(item: {
  sha1_hash?: string | null;
  path: string;
}): string {
  return item.sha1_hash || item.path;
}
