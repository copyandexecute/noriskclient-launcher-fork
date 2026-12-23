import { useEffect, useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";

import { sortModsByAvailability, type ModVersionCheck } from "../../../lib/mod-version-check";
import { getLocalContent } from "../../../services/profile-service";
import UnifiedService from "../../../services/unified-service";
import { ContentType } from "../../../types/content";
import { ModPlatform } from "../../../types/unified";
import { parseErrorMessage } from "../../../utils/error-utils";
import { getContentPlatform, getUpdateIdentifier } from "../../../utils/update-identifier-utils";
import { Combobox } from "../../ui/Combobox";
import { StatusMessage } from "../../ui/StatusMessage";
import { Section } from "./SettingsSection";

interface ModVersionCheckSectionProps {
  profileId: string;
  loader: string;
  versions: string[];
}

async function checkMods(profileId: string, loader: string, gameVersion: string): Promise<ModVersionCheck> {
  const content = await getLocalContent({
    profile_id: profileId,
    content_type: ContentType.Mod,
    calculate_hashes: true,
    fetch_modrinth_data: true,
    cache_behaviour: "stale_while_revalidate",
  });
  const mods = content.filter((mod) => !mod.is_disabled);

  const platforms: Record<string, ModPlatform> = {};
  const fingerprints: Record<string, number> = {};
  for (const mod of mods) {
    const identifier = getUpdateIdentifier(mod);
    if (!identifier) continue;
    platforms[identifier] = getContentPlatform(mod) === "CurseForge" ? ModPlatform.CurseForge : ModPlatform.Modrinth;
    if (mod.curseforge_info?.fingerprint != null) fingerprints[identifier] = mod.curseforge_info.fingerprint;
  }

  const { updates, failed_platforms = [] } = await UnifiedService.checkModUpdates(
    {
      hashes: Object.keys(platforms),
      algorithm: "sha1",
      loaders: [loader],
      game_versions: [gameVersion],
      hash_platforms: platforms,
      hash_fingerprints: fingerprints,
    },
    "stale_while_revalidate",
  );

  return sortModsByAvailability(
    mods,
    (mod) => (getUpdateIdentifier(mod) ?? "") in updates,
    !failed_platforms.includes(ModPlatform.Modrinth),
  );
}

function ModNames({ icon, color, title, names }: { icon: string; color: string; title: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <div className="font-minecraft text-sm">
      <p className={`flex items-center gap-2 ${color}`}>
        <Icon icon={icon} className="h-4 w-4 shrink-0" />
        {title}
      </p>
      <p className="mt-1 max-h-32 overflow-y-auto pl-6 text-xs text-white/60 custom-scrollbar">{names.join(", ")}</p>
    </div>
  );
}

export function ModVersionCheckSection({ profileId, loader, versions }: ModVersionCheckSectionProps) {
  const { t } = useTranslation();
  const [version, setVersion] = useState("");
  const [check, setCheck] = useState<ModVersionCheck | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCheck(null);
    setError(null);
    if (!version) return;
    let alive = true;
    checkMods(profileId, loader, version)
      .then((result) => alive && setCheck(result))
      .catch((err) => alive && setError(parseErrorMessage(err)));
    return () => {
      alive = false;
    };
  }, [profileId, loader, version]);

  const total = check ? check.available.length + check.missing.length + check.unknown.length : 0;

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
                title={t("profiles.settings.modCheck.available", { available: check.available.length, total, version })}
                names={check.available}
              />
              <ModNames
                icon="solar:close-circle-bold"
                color="text-red-400"
                title={t("profiles.settings.modCheck.missing", { version })}
                names={check.missing}
              />
              <ModNames
                icon="solar:question-circle-bold"
                color="text-amber-300"
                title={t("profiles.settings.modCheck.unknown")}
                names={check.unknown}
              />
            </>
          )}
        </div>
      )}
    </Section>
  );
}
