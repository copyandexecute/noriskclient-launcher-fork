import { useEffect, useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";

import { namesOf, type VersionChangePlan } from "../../../lib/version-change-plan";
import { loadVersionChangePlan } from "../../../services/version-change-service";
import type { LocalContentItem, ModLoader } from "../../../types/profile";
import { parseErrorMessage } from "../../../utils/error-utils";
import { Combobox } from "../../ui/Combobox";
import { StatusMessage } from "../../ui/StatusMessage";
import { Section } from "./SettingsSection";

interface ModVersionCheckSectionProps {
  profileId: string;
  loader: ModLoader;
  versions: string[];
}

function ModNames({ icon, color, title, mods }: { icon: string; color: string; title: string; mods: LocalContentItem[] }) {
  if (mods.length === 0) return null;
  return (
    <div className="font-minecraft text-sm">
      <p className={`flex items-center gap-2 ${color}`}>
        <Icon icon={icon} className="h-4 w-4 shrink-0" />
        {title}
      </p>
      <p className="mt-1 max-h-32 overflow-y-auto pl-6 text-xs text-white/60 custom-scrollbar">{namesOf(mods)}</p>
    </div>
  );
}

export function ModVersionCheckSection({ profileId, loader, versions }: ModVersionCheckSectionProps) {
  const { t } = useTranslation();
  const [version, setVersion] = useState("");
  const [check, setCheck] = useState<VersionChangePlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCheck(null);
    setError(null);
    if (!version) return;
    let alive = true;
    loadVersionChangePlan({ id: profileId, loader }, version)
      .then((result) => alive && setCheck(result))
      .catch((err) => alive && setError(parseErrorMessage(err)));
    return () => {
      alive = false;
    };
  }, [profileId, loader, version]);

  const total = check ? check.supported.length + check.unsupported.length + check.unknown.length : 0;

  return (
    <Section title={t("profiles.settings.modCheck.title")} description={t("profiles.settings.modCheck.description")}>
      <Combobox
        selectOnly
        value={version}
        onChange={setVersion}
        options={versions}
        placeholder={t("profiles.settings.modCheck.choose")}
      />
      {version && (
        <div className="mt-3 space-y-3">
          {error && <StatusMessage type="error" message={error} />}
          {!check && !error && (
            <div className="flex items-center gap-2 font-smallcaps text-white/60">
              <Icon icon="svg-spinners:ring-resize" className="h-5 w-5" />
              {t("profiles.settings.modCheck.checking")}
            </div>
          )}
          {check && total === 0 && (
            <p className="font-minecraft text-sm text-white/60">{t("profiles.settings.modCheck.noMods")}</p>
          )}
          {check && total > 0 && (
            <>
              <ModNames
                icon="solar:check-circle-bold"
                color="text-green-400"
                title={t("profiles.settings.modCheck.available", { available: check.supported.length, total, version })}
                mods={check.supported}
              />
              <ModNames
                icon="solar:close-circle-bold"
                color="text-red-400"
                title={t("profiles.settings.modCheck.missing", { version })}
                mods={check.unsupported}
              />
              <ModNames
                icon="solar:question-circle-bold"
                color="text-amber-300"
                title={t("profiles.settings.modCheck.unknown")}
                mods={check.unknown}
              />
            </>
          )}
        </div>
      )}
    </Section>
  );
}
