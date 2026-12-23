import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { SearchStyleInput } from "../../ui/Input";
import { Button } from "../../ui/buttons/Button";
import { SettingsSection } from "../../ui/settings/SettingsSection";
import { SettingRow } from "../../ui/settings/SettingRow";
import { toast } from "../../ui/GlobalToaster";
import { applyDesign, currentDesignCode, readDesignCode } from "../../../services/launcher-design-service";
import { useSettingsKeywords } from "./settings-context";

export function DesignCodeSection() {
  const { t } = useTranslation();
  const kw = useSettingsKeywords();
  const [code, setCode] = useState("");
  const design = readDesignCode(code);
  const isInvalid = code.trim() !== "" && !design;

  const copy = () =>
    navigator.clipboard.writeText(currentDesignCode()).then(
      () => toast.success(t("settings.design_code.copied")),
      () => toast.error(t("settings.design_code.copy_failed")),
    );

  const apply = () => {
    if (!design) return;
    applyDesign(design);
    setCode("");
    toast.success(t("settings.design_code.applied"));
  };

  return (
    <SettingsSection
      id="settings-section-design-code"
      title={t("settings.design_code.title")}
      icon="solar:share-bold"
      keywords={kw("settings.design_code.title", "share", "teilen", "code", "theme", "design", "import", "export")}
      description={t("settings.design_code.description")}
    >
      <SettingRow label={t("settings.design_code.own")}>
        <Button variant="flat" size="sm" onClick={copy} icon={<Icon icon="solar:copy-bold" />}>
          {t("settings.design_code.copy")}
        </Button>
      </SettingRow>
      <SettingRow label={t("settings.design_code.other")} vertical>
        <div className="flex items-start gap-3">
          <div
            className="w-11 h-11 shrink-0 rounded-md border-2 border-white/20"
            style={{ backgroundColor: design?.accent }}
          />
          <SearchStyleInput
            value={code}
            onChange={(event) => setCode(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && apply()}
            placeholder="NRC-DESIGN-1:..."
            aria-label={t("settings.design_code.other")}
            maxLength={100}
            error={isInvalid ? t("settings.design_code.invalid") : undefined}
            className="text-sm"
          />
          <Button variant="flat" size="md" onClick={apply} disabled={!design}>
            {t("settings.design_code.apply")}
          </Button>
        </div>
      </SettingRow>
    </SettingsSection>
  );
}
