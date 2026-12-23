import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatGb } from "../../../lib/format-memory";
import { getSystemRamMb } from "../../../services/profile-service";
import { logError } from "../../../utils/logging-utils";
import { RangeSlider } from "../../ui/RangeSlider";
import { ToggleSwitch } from "../../ui/ToggleSwitch";
import { SettingRow } from "../../ui/settings/SettingRow";
import { SettingsSection } from "../../ui/settings/SettingsSection";
import { useSettingsConfig, useSettingsKeywords } from "./settings-context";

export function GlobalMemorySection() {
  const { t } = useTranslation();
  const kw = useSettingsKeywords();
  const { tempConfig, setTempConfig, saving } = useSettingsConfig();
  const [systemRamMb, setSystemRamMb] = useState<number | null>(null);

  useEffect(() => {
    getSystemRamMb()
      .then(setSystemRamMb)
      .catch((error) => logError(`Failed to get system RAM: ${error}`));
  }, []);

  if (!tempConfig) return null;
  const memory = tempConfig.global_memory_settings;

  return (
    <SettingsSection
      id="settings-section-memory"
      title={t("profiles.settings.memoryAllocated")}
      icon="solar:ssd-round-bold"
      keywords={kw("settings.global_memory", "ram", "memory", "arbeitsspeicher", "speicher")}
    >
      <SettingRow
        label={t("settings.global_memory")}
        description={t("settings.global_memory.tooltip")}
        disabled={saving}
      >
        <ToggleSwitch
          checked={tempConfig.use_global_memory}
          onChange={(checked) => setTempConfig({ ...tempConfig, use_global_memory: checked })}
          disabled={saving}
          size="md"
        />
      </SettingRow>
      {tempConfig.use_global_memory && systemRamMb !== null && (
        <SettingRow label={t("profiles.settings.globalMemoryAllocated")} disabled={saving} vertical>
          <RangeSlider
            value={memory.max}
            onChange={(max) => setTempConfig({ ...tempConfig, global_memory_settings: { ...memory, max } })}
            min={512}
            max={systemRamMb}
            step={512}
            disabled={saving}
            variant="flat"
            size="sm"
            showValue={false}
            valueLabel={formatGb(memory.max)}
          />
        </SettingRow>
      )}
    </SettingsSection>
  );
}
