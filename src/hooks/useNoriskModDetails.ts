import { useCallback, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTranslation } from "react-i18next";
import type { LocalContentItem } from "../types/profile";
import { useIconCacheStore } from "../store/icon-cache-store";
import { isOwnModule } from "../lib/pack-preview-order";
import {
  defaultDescriptionKey,
  JAR_LANGUAGE_CODES,
  noriskModDetails,
  type NoriskModDetails,
  type NoriskModJarInfo,
} from "../lib/norisk-mods";

export function isOwnNoriskMod(item: LocalContentItem): boolean {
  return !!item.norisk_info && isOwnModule(item.norisk_info.mod_id);
}

function jarKey(item: LocalContentItem): string {
  return `${item.path_str}|${item.file_size}`;
}

async function loadMissingJarInfos(items: LocalContentItem[]): Promise<void> {
  const { noriskModJars, mergeNoriskModJars } = useIconCacheStore.getState();
  const wanted = items.filter(
    (item) => isOwnNoriskMod(item) && item.file_size > 0 && noriskModJars[jarKey(item)] === undefined,
  );
  if (wanted.length === 0) return;
  try {
    const infos = await invoke<Record<string, NoriskModJarInfo>>("get_mod_infos", {
      jarPaths: wanted.map((item) => item.path_str),
      languages: JAR_LANGUAGE_CODES,
    });
    mergeNoriskModJars(Object.fromEntries(wanted.map((item) => [jarKey(item), infos[item.path_str] ?? null])));
  } catch (err) {
    console.error("[useNoriskModDetails] Failed to read NoRisk mod jars:", err);
  }
}

export function useNoriskModDetails(items: LocalContentItem[]) {
  const { t, i18n } = useTranslation();
  const jars = useIconCacheStore((state) => state.noriskModJars);

  useEffect(() => {
    void loadMissingJarInfos(items);
  }, [items]);

  return useCallback(
    (item: LocalContentItem): NoriskModDetails | null => {
      const modId = item.norisk_info?.mod_id;
      if (!modId || !isOwnModule(modId)) return null;
      const defaultDescription = t(defaultDescriptionKey(modId), { defaultValue: "" });
      return noriskModDetails(modId, jars[jarKey(item)] ?? null, i18n.language, defaultDescription);
    },
    [i18n.language, jars, t],
  );
}
