import { toast } from "react-hot-toast";
import i18n from "../i18n/i18n";
import UnifiedService from "../services/unified-service";
import type { ModPackSource, Profile } from "../types/profile";
import { ModPlatform, type UnifiedVersion } from "../types/unified";
import { parseErrorMessage } from "./error-utils";
import { findModpackVersionForProfile } from "./modpack-version-match";

interface ModpackProject {
  id: string;
  source: ModPlatform;
  title: string;
}

function modpackSource(project: ModpackProject, version: UnifiedVersion): ModPackSource {
  return project.source === ModPlatform.CurseForge
    ? { source: "curse_forge", project_id: Number(project.id), file_id: Number(version.id) }
    : { source: "modrinth", project_id: project.id, version_id: version.id };
}

async function loadVersionsForProfile(
  project: ModpackProject,
  profile: Profile,
): Promise<UnifiedVersion[]> {
  const { versions } = await UnifiedService.getModVersions({
    source: project.source,
    project_id: project.id,
    game_versions: [profile.game_version],
  });
  return versions;
}

async function resolveVersion(
  project: ModpackProject,
  profile: Profile,
  chosenVersion?: UnifiedVersion,
): Promise<UnifiedVersion> {
  const versions = chosenVersion
    ? [chosenVersion]
    : await loadVersionsForProfile(project, profile);
  const version = findModpackVersionForProfile(profile, versions);
  if (version) return version;

  const message = chosenVersion ? "modpack_version_mismatch" : "no_compatible_version";
  throw new Error(
    i18n.t(`content.install.${message}`, {
      title: project.title,
      profile: profile.name,
      loader: profile.loader,
      version: profile.game_version,
    }),
  );
}

export async function addModpackModsToProfile(
  project: ModpackProject,
  profile: Profile,
  chosenVersion?: UnifiedVersion,
): Promise<boolean> {
  const { title } = project;
  const toastId = toast.loading(i18n.t("content.install.modpack_mods_adding", { title }));
  try {
    const version = await resolveVersion(project, profile, chosenVersion);
    const file = version.files.find((f) => f.primary) ?? version.files[0];
    if (!file) throw new Error(i18n.t("content.install.modpack_no_files"));

    const { added, already_there } = await UnifiedService.addModpackToProfile({
      download_url: file.url,
      modpack_source: modpackSource(project, version),
      profile_id: profile.id,
    });
    const message = added > 0 ? "modpack_mods_added" : "modpack_mods_none_missing";
    toast.success(
      i18n.t(`content.install.${message}`, { title, added, existing: already_there }),
      { id: toastId, duration: 5000 },
    );
    return added > 0;
  } catch (error) {
    console.error("Failed to add the mods of a modpack:", error);
    toast.error(parseErrorMessage(error), { id: toastId });
    return false;
  }
}
