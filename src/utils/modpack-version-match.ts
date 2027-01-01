import type { Profile } from "../types/profile";
import type { UnifiedVersion } from "../types/unified";

const newestFirst = (a: UnifiedVersion, b: UnifiedVersion) =>
  new Date(b.date_published).getTime() - new Date(a.date_published).getTime();

export function findModpackVersionForProfile(
  profile: Pick<Profile, "game_version" | "loader">,
  versions: UnifiedVersion[],
): UnifiedVersion | null {
  const matching = versions
    .filter(
      (version) =>
        version.game_versions.includes(profile.game_version) &&
        (version.loaders.length === 0 ||
          version.loaders.some((loader) => loader.toLowerCase() === profile.loader.toLowerCase())),
    )
    .sort(newestFirst);
  return matching.find((version) => version.release_type === "release") ?? matching[0] ?? null;
}
