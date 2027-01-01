import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { useProfileStore } from "../store/profile-store";
import { useSnapshotProfileStore } from "../store/snapshot-profile-store";
import type { VersionManifest } from "../types/minecraft";
import { parseErrorMessage } from "../utils/error-utils";
import { useProfileLaunch } from "./useProfileLaunch";

async function prepareSnapshotProfile(name: string): Promise<string> {
  const { latest } = await invoke<VersionManifest>("get_minecraft_versions", { fresh: true });
  const { profiles, createProfile, patchProfile } = useProfileStore.getState();
  const { profileId, setProfileId } = useSnapshotProfileStore.getState();
  const existing = profiles.find((profile) => profile.id === profileId);

  if (!existing) {
    const createdId = await createProfile({ name, game_version: latest.snapshot, loader: "vanilla" });
    setProfileId(createdId);
    return createdId;
  }
  if (existing.game_version !== latest.snapshot) {
    await patchProfile(existing.id, { game_version: latest.snapshot });
  }
  return existing.id;
}

export function usePlayLatestSnapshot() {
  const { t } = useTranslation();
  const profileId = useSnapshotProfileStore((state) => state.profileId);
  const { isLaunching, handleLaunch } = useProfileLaunch({ profileId: profileId ?? "" });
  const [preparing, setPreparing] = useState(false);
  const [readyId, setReadyId] = useState<string | null>(null);

  useEffect(() => {
    if (!readyId || readyId !== profileId) return;
    setReadyId(null);
    void handleLaunch();
  }, [readyId, profileId]);

  const play = async () => {
    setPreparing(true);
    try {
      setReadyId(await prepareSnapshotProfile(t("profiles.snapshot.profileName")));
    } catch (err) {
      toast.error(t("profiles.snapshot.error", { error: parseErrorMessage(err) }));
    } finally {
      setPreparing(false);
    }
  };

  return { play, busy: preparing || isLaunching };
}
