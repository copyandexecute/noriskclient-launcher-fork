import { useEffect, useState } from "react";
import { useLatest } from "./useLatest";
import * as ProfileService from "../services/profile-service";
import type { Profile } from "../types/profile";
import type { UnifiedVersion } from "../types/unified";

const PARALLEL_CHECKS = 12;

interface InstallTarget {
  project_id: string;
  project_type?: string;
}

interface ProfileInstallStatus {
  installed: boolean;
  inNoriskPack: boolean;
}

const preferOwn = (own: string, supported: string[] | undefined) =>
  supported?.includes(own) ? own : supported?.[0];

export function useProfileInstallStatus(
  project: InstallTarget,
  version: UnifiedVersion | null | undefined,
  profiles: Profile[],
): Record<string, ProfileInstallStatus> {
  const [statuses, setStatuses] = useState<Record<string, ProfileInstallStatus>>({});
  const profileKey = profiles.map((p) => p.id).join(",");
  const latest = useLatest({ version, profiles });

  useEffect(() => {
    let cancelled = false;
    const { version, profiles } = latest.current;
    setStatuses({});
    const file = version ? version.files.find((f) => f.primary) ?? version.files[0] : undefined;
    const check = (profile: Profile): Promise<ProfileInstallStatus> => {
      const fitsProfile =
        !version || (version.game_versions.includes(profile.game_version) && version.loaders.includes(profile.loader));
      return ProfileService.isContentInstalled({
        profile_id: profile.id,
        project_id: project.project_id,
        project_type: project.project_type,
        version_id: version?.id,
        game_version: preferOwn(profile.game_version, version?.game_versions),
        loader: preferOwn(profile.loader, version?.loaders),
        file_hash_sha1: file?.hashes?.sha1,
        pack_version_number: version?.version_number,
        file_name: file?.filename,
      })
        .then((status) => ({
          installed: !!status?.is_installed,
          inNoriskPack:
            fitsProfile && !!status?.is_included_in_norisk_pack && status.norisk_pack_item_details?.is_enabled !== false,
        }))
        .catch(() => ({ installed: false, inNoriskPack: false }));
    };

    (async () => {
      for (let i = 0; i < profiles.length && !cancelled; i += PARALLEL_CHECKS) {
        const chunk = profiles.slice(i, i + PARALLEL_CHECKS);
        const results = await Promise.all(chunk.map(check));
        if (cancelled) return;
        setStatuses((prev) => ({ ...prev, ...Object.fromEntries(chunk.map((p, index) => [p.id, results[index]])) }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [project.project_id, project.project_type, version?.id, profileKey, latest]);

  return statuses;
}
