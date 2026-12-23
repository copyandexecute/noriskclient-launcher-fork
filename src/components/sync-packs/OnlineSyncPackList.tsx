import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";

import type { SyncPack } from "../../types/syncPacks";
import { formatBytes, formatRelativeTime } from "../../utils/format-relative-time";
import { Tooltip } from "../ui/Tooltip";
import type { OnlineSyncPacksController } from "./useOnlineSyncPacks";

interface OnlineSyncPackListProps {
  localPacks: SyncPack[];
  controller: OnlineSyncPacksController;
}

export function OnlineSyncPackList({ localPacks, controller }: OnlineSyncPackListProps) {
  const { t } = useTranslation();
  const { online, isBusy, load, remove } = controller;
  const missing = online.filter((entry) => !localPacks.some((pack) => pack.id === entry.id));
  if (missing.length === 0) return null;

  const actions = [
    { icon: "solar:cloud-download-bold", label: "syncPacks.online.load", run: load, hover: "hover:text-white" },
    { icon: "solar:trash-bin-trash-bold", label: "syncPacks.online.remove", run: remove, hover: "hover:text-red-400" },
  ];

  return (
    <div className="mt-6 space-y-2">
      <div className="px-1 font-minecraft normal-case">
        <div className="text-sm text-white/70">{t("syncPacks.online.title")}</div>
        <div className="text-xs text-white/40">{t("syncPacks.online.hint")}</div>
      </div>
      {missing.map((entry) => (
        <div
          key={entry.id}
          className="flex items-center gap-3 rounded-lg border border-dashed border-white/15 bg-black/20 px-4 py-3"
        >
          <Icon icon="solar:cloud-bold" className="h-6 w-6 flex-shrink-0 text-white/40" />
          <div className="min-w-0 flex-1 font-minecraft normal-case">
            <div className="truncate text-lg text-white">{entry.name}</div>
            <div className="truncate text-xs text-white/45">
              {formatBytes(entry.size_bytes)}  |  {formatRelativeTime(new Date(entry.updated_at).toISOString())}
            </div>
          </div>
          {actions.map(({ icon, label, run, hover }) => (
            <Tooltip key={label} content={t(label)} position="top" wrapperClassName="flex-shrink-0">
              <button
                onClick={() => void run(entry)}
                disabled={isBusy}
                aria-label={t(label)}
                className={`flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-black/40 text-white/60 transition-colors hover:border-white/20 disabled:opacity-30 ${hover}`}
              >
                <Icon icon={icon} className="h-4 w-4" />
              </button>
            </Tooltip>
          ))}
        </div>
      ))}
    </div>
  );
}
