import type { LocalContentItem } from "../types/profile";

export interface ModVersionCheck {
  available: string[];
  missing: string[];
  unknown: string[];
}

export function modName(item: LocalContentItem): string {
  return item.modrinth_info?.name ?? item.curseforge_info?.name ?? item.filename;
}

export function sortModsByAvailability(
  mods: LocalContentItem[],
  hasVersion: (mod: LocalContentItem) => boolean,
  modrinthAnswered: boolean,
): ModVersionCheck {
  const check: ModVersionCheck = { available: [], missing: [], unknown: [] };
  for (const mod of mods) {
    const isMissingOnModrinth = modrinthAnswered && !!mod.modrinth_info && mod.curseforge_info?.fingerprint == null;
    const group = hasVersion(mod) ? check.available : isMissingOnModrinth ? check.missing : check.unknown;
    group.push(modName(mod));
  }
  for (const group of Object.values(check)) group.sort((a: string, b: string) => a.localeCompare(b));
  return check;
}
