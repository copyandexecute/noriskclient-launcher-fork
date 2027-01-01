import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Icon } from "@iconify/react";
import { openPath } from "@tauri-apps/plugin-opener";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { useConfirmDialog } from "../../../hooks/useConfirmDialog";
import {
  emptyTrash,
  getStorageReport,
  type ProfileFolder,
  type StorageArea,
  type StorageAreaKind,
  type StorageReport,
} from "../../../services/storage-service";
import { useThemeStore } from "../../../store/useThemeStore";
import { parseErrorMessage } from "../../../utils/error-utils";
import { formatBytes } from "../../../utils/format-relative-time";
import { openProfileFolder } from "../../../utils/open-profile-folder";
import { AccentButton } from "../../ui/AccentButton";
import { SettingsSection } from "../../ui/settings/SettingsSection";

const AREA_ICONS: Record<StorageAreaKind, string> = {
  mods: "solar:box-bold",
  game: "solar:gamepad-bold",
  java: "solar:code-bold",
  clips: "solar:videocamera-record-bold",
  backups: "solar:archive-bold",
  trash: "solar:trash-bin-trash-bold",
  other: "solar:folder-bold",
};

const sumBytes = (items: { bytes: number }[]) => items.reduce((sum, item) => sum + item.bytes, 0);

interface SizeRowProps {
  icon: string;
  label: string;
  description?: string;
  bytes: number;
  total: number;
  children: ReactNode;
}

function SizeRow({ icon, label, description, bytes, total, children }: SizeRowProps) {
  const accentColor = useThemeStore((state) => state.accentColor);
  return (
    <div className="flex items-center gap-3 py-3">
      <Icon icon={icon} className="w-5 h-5 flex-shrink-0 text-white/60" />
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-3 font-minecraft">
          <span title={label} className="truncate text-base text-white">{label}</span>
          <span className="flex-shrink-0 text-sm text-white/70">{formatBytes(bytes)}</span>
        </div>
        <div className="h-1 mt-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full"
            style={{ width: `${(bytes / total) * 100}%`, backgroundColor: accentColor.value }}
          />
        </div>
        {description && <p className="mt-1.5 font-minecraft text-xs text-white/50">{description}</p>}
      </div>
      <div className="flex flex-shrink-0 gap-2">{children}</div>
    </div>
  );
}

function ProfileRow({ profile, total }: { profile: ProfileFolder; total: number }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="border-b border-white/10 last:border-b-0">
      <SizeRow
        icon="solar:user-id-bold"
        label={profile.names.join(", ")}
        description={profile.names.length > 1 ? t("settings.storage.shared_folder") : undefined}
        bytes={profile.bytes}
        total={total}
      >
        <AccentButton
          className="w-10 h-10 px-0"
          icon={expanded ? "solar:alt-arrow-up-bold" : "solar:alt-arrow-down-bold"}
          title={t("settings.storage.show_folders")}
          disabled={profile.folders.length === 0}
          onClick={() => setExpanded((shown) => !shown)}
        />
        <AccentButton
          className="w-10 h-10 px-0"
          icon="solar:folder-open-bold"
          title={t("profiles.openFolder")}
          onClick={() => openProfileFolder(profile.profile_id)}
        />
      </SizeRow>
      {expanded && (
        <div className="pb-3 pl-8">
          {profile.folders.map((folder) => (
            <button
              key={folder.name}
              type="button"
              title={t("profiles.openFolder")}
              onClick={() => openProfileFolder(profile.profile_id, folder.name)}
              className="flex w-full items-center gap-2 px-2 py-1.5 rounded font-minecraft text-sm text-white/60 hover:bg-white/5 hover:text-white transition-colors"
            >
              <Icon icon="solar:folder-bold" className="w-4 h-4 flex-shrink-0" />
              <span className="flex-1 min-w-0 truncate text-left">{folder.name}</span>
              <span className="flex-shrink-0">{formatBytes(folder.bytes)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function StorageTab() {
  const { t } = useTranslation();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [report, setReport] = useState<StorageReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);

  const measure = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setReport(await getStorageReport());
    } catch (err) {
      setError(parseErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    measure();
  }, [measure]);

  const openArea = async (area: StorageArea) => {
    try {
      await openPath(area.path);
    } catch (err) {
      toast.error(t("profiles.openFolderError", { error: parseErrorMessage(err) }));
    }
  };

  const clearTrash = async (area: StorageArea) => {
    const confirmed = await confirm({
      title: t("settings.storage.empty_trash_title", { size: formatBytes(area.bytes) }),
      message: t("settings.storage.empty_trash_message"),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      type: "danger",
      fullscreen: true,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const failed = await emptyTrash();
      if (failed > 0) toast.error(t("settings.storage.empty_trash_partly"));
      else toast.success(t("settings.storage.empty_trash_done"));
    } catch (err) {
      toast.error(parseErrorMessage(err));
    }
    await measure();
  };

  const total = report ? sumBytes(report.profiles) + sumBytes(report.areas) : 0;
  const share = Math.max(total, 1);

  return (
    <div className="space-y-6">
      <SettingsSection
        id="settings-section-storage-overview"
        title={t("settings.storage.title")}
        icon="solar:ssd-round-bold"
        headerActions={
          <AccentButton icon="solar:refresh-bold" disabled={busy} onClick={measure}>
            {busy ? t("settings.storage.measuring") : t("common.refresh")}
          </AccentButton>
        }
      >
        {error && <p className="py-3 font-minecraft text-sm text-red-300">{error}</p>}
        {report && (
          <div className="flex flex-wrap gap-x-10 gap-y-3 py-3 font-minecraft">
            <div>
              <p className="text-xs text-white/50">{t("settings.storage.used")}</p>
              <p className="text-2xl text-white">{formatBytes(total)}</p>
            </div>
            {report.free_bytes !== null && (
              <div>
                <p className="text-xs text-white/50">{t("settings.storage.free")}</p>
                <p className="text-2xl text-white">{formatBytes(report.free_bytes)}</p>
              </div>
            )}
          </div>
        )}
      </SettingsSection>

      {report && (
        <>
          <SettingsSection
            id="settings-section-storage-profiles"
            title={t("nav.profiles")}
            icon="solar:user-id-bold"
            description={t("settings.storage.profiles_hint")}
          >
            {report.profiles.filter((profile) => profile.bytes > 0).map((profile) => (
              <ProfileRow key={profile.profile_id} profile={profile} total={share} />
            ))}
          </SettingsSection>

          <SettingsSection
            id="settings-section-storage-everything-else"
            title={t("settings.storage.everything_else")}
            icon="solar:layers-bold"
          >
            {report.areas.map((area) => (
              <div key={area.kind} className="border-b border-white/10 last:border-b-0">
                <SizeRow
                  icon={AREA_ICONS[area.kind]}
                  label={t(`settings.storage.area.${area.kind}`)}
                  description={t(`settings.storage.area.${area.kind}_hint`)}
                  bytes={area.bytes}
                  total={share}
                >
                  {area.kind === "trash" && (
                    <AccentButton
                      className="w-auto h-10"
                      icon="solar:trash-bin-trash-bold"
                      disabled={busy}
                      onClick={() => clearTrash(area)}
                    >
                      {t("settings.storage.empty_trash")}
                    </AccentButton>
                  )}
                  <AccentButton
                    className="w-10 h-10 px-0"
                    icon="solar:folder-open-bold"
                    title={t("profiles.openFolder")}
                    onClick={() => openArea(area)}
                  />
                </SizeRow>
              </div>
            ))}
          </SettingsSection>
        </>
      )}

      {confirmDialog}
    </div>
  );
}
