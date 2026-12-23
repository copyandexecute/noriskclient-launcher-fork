import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";

import { onlineSyncPacksEnabled } from "../../services/feature-flags-service";
import * as SyncPackService from "../../services/sync-pack-service";
import { useFeatureFlagsStore } from "../../store/feature-flags-store";
import { useMinecraftAuthStore } from "../../store/minecraft-auth-store";
import type { OnlineSyncPack, SyncPack } from "../../types/syncPacks";
import { translateApiError } from "../../utils/nrc-error-translations";
import { logError } from "../../utils/logging-utils";
import type { SyncPacksController } from "./useSyncPacks";

export function useOnlineSyncPacks({ confirmDanger, refresh, setExpandedPack }: SyncPacksController) {
  const { t } = useTranslation();
  const accountId = useMinecraftAuthStore((state) => state.activeAccount?.id);
  const flagOn = useFeatureFlagsStore((state) => onlineSyncPacksEnabled(state.flags));
  const enabled = flagOn && !!accountId;

  const [online, setOnline] = useState<OnlineSyncPack[]>([]);
  const [isBusy, setIsBusy] = useState(false);

  const reload = useCallback(async () => {
    setOnline((await SyncPackService.listOnlineSyncPacks()).packs);
  }, []);

  useEffect(() => {
    setOnline([]);
    if (!enabled) return;

    let stale = false;
    SyncPackService.listOnlineSyncPacks()
      .then(({ packs }) => {
        if (!stale) setOnline(packs);
      })
      .catch((err) => logError(`[SyncPacks] Could not list the online sync packs: ${err?.message ?? err}`));
    return () => {
      stale = true;
    };
  }, [enabled, accountId]);

  const run = useCallback(
    async (action: () => Promise<void>) => {
      setIsBusy(true);
      try {
        await action();
        await reload();
      } catch (err) {
        toast.error(translateApiError(err));
      } finally {
        setIsBusy(false);
      }
    },
    [reload],
  );

  const save = useCallback(
    (pack: SyncPack) =>
      run(async () => {
        await SyncPackService.saveSyncPackOnline(pack.id);
        toast.success(t("syncPacks.online.saved", { name: pack.name }));
      }),
    [run, t],
  );

  const load = useCallback(
    (entry: OnlineSyncPack) =>
      run(async () => {
        const { pack, rejected_mods } = await SyncPackService.loadOnlineSyncPack(entry.id);
        await refresh();
        setExpandedPack(pack.id);
        toast.success(t("syncPacks.online.loaded", { name: pack.name }));
        if (rejected_mods.length > 0) toast(t("syncPacks.importRejected", { mods: rejected_mods.join(", ") }));
      }),
    [refresh, run, setExpandedPack, t],
  );

  const remove = useCallback(
    async (entry: OnlineSyncPack) => {
      const confirmed = await confirmDanger(
        {
          title: "syncPacks.online.remove",
          message: "syncPacks.online.removeConfirm",
          confirm: "syncPacks.delete",
        },
        { name: entry.name },
      );
      if (!confirmed) return;
      await run(async () => {
        await SyncPackService.deleteOnlineSyncPack(entry.id);
        toast.success(t("syncPacks.online.removed", { name: entry.name }));
      });
    },
    [confirmDanger, run, t],
  );

  const byId = useMemo(() => new Map(online.map((entry) => [entry.id, entry])), [online]);

  return { enabled, isBusy, online, byId, save, load, remove };
}

export type OnlineSyncPacksController = ReturnType<typeof useOnlineSyncPacks>;
