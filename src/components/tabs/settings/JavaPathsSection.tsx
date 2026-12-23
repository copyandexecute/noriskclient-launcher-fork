import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { AccentButton } from "../../ui/AccentButton";
import { PATH_FIELD_CLASS } from "../../ui/settings/path-field";
import { SettingRow } from "../../ui/settings/SettingRow";
import { SettingsSection } from "../../ui/settings/SettingsSection";
import { cn } from "../../../lib/utils";
import { redactUserPath } from "../../../lib/streamer-mode";
import { useStreamerMode } from "../../../store/streamer-mode-store";
import { parseErrorMessage } from "../../../utils/error-utils";
import { useSettingsConfig, useSettingsKeywords } from "./settings-context";

const JAVA_VERSIONS = [8, 16, 17, 21, 25];

export function JavaPathsSection() {
  const { t } = useTranslation();
  const kw = useSettingsKeywords();
  const streamerMode = useStreamerMode();
  const { tempConfig, setTempConfig, saving } = useSettingsConfig();
  const [checking, setChecking] = useState(false);
  const paths: Record<string, string> = tempConfig?.java_paths ?? {};
  const disabled = saving || checking || !tempConfig;

  const setPath = (version: number, path: string | null) => {
    if (!tempConfig) return;
    const { [version]: _, ...others } = paths;
    setTempConfig({ ...tempConfig, java_paths: path ? { ...others, [version]: path } : others });
  };

  const choose = async (version: number) => {
    setChecking(true);
    try {
      const path = await open({ title: t("settings.java.select_java_executable"), directory: false, multiple: false });
      if (!path) return;
      const { major_version: found } = await invoke<{ major_version: number }>("get_java_info_command", { path });
      if (found === version) {
        setPath(version, path);
      } else {
        toast.error(t("settings.java_paths.wrong_version", { found, version }));
      }
    } catch (error) {
      toast.error(t("java.validation_error", { error: parseErrorMessage(error) }));
    } finally {
      setChecking(false);
    }
  };

  return (
    <SettingsSection
      id="settings-section-java"
      title={t("settings.java_paths.title")}
      icon="solar:cup-hot-bold"
      keywords={kw("settings.java_paths.title", "java", "jdk", "jre", "path", "pfad")}
      description={t("settings.java_paths.description")}
    >
      {JAVA_VERSIONS.map((version) => (
        <SettingRow key={version} label={`Java ${version}`} disabled={saving} vertical className="gap-2">
          <div className="flex gap-3">
            <input
              type="text"
              value={redactUserPath(paths[version] ?? "", streamerMode)}
              placeholder={t("settings.java_paths.placeholder")}
              className={cn(PATH_FIELD_CLASS, "min-w-0 normal-case")}
              disabled={disabled}
              readOnly
            />
            {paths[version] && (
              <AccentButton
                className="w-12 h-12 px-0"
                icon="solar:close-circle-bold"
                disabled={disabled}
                onClick={() => setPath(version, null)}
                title={t("settings.java_paths.reset")}
              />
            )}
            <AccentButton
              className="w-12 h-12 px-0"
              icon="solar:folder-open-bold"
              disabled={disabled}
              onClick={() => void choose(version)}
              title={t("settings.java.select_java_executable")}
            />
          </div>
        </SettingRow>
      ))}
    </SettingsSection>
  );
}
