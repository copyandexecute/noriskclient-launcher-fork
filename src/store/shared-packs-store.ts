import { create } from "zustand";
import i18n from "../i18n/i18n";
import { toast } from "../components/ui/GlobalToaster";
import { syncSharedPacks } from "../services/shared-pack-service";
import { ContentType } from "../types/content";
import type { SharedPack } from "../types/shared-packs";
import { log } from "../utils/logging-utils";
import { useAppDragDropStore } from "./appStore";
import { contentCacheKey, useContentCacheStore } from "./content-cache-store";
import { useProfileStore } from "./profile-store";

interface SharedPacksState {
  packs: SharedPack[];
  sync: () => Promise<void>;
  clear: () => void;
}

const isInvitation = (pack: SharedPack) => !pack.joined;

export const invitationFrom = (pack: SharedPack) => pack.members.find((member) => member.owner)?.name ?? "";

async function showNewMods(profileIds: string[]) {
  const cache = useContentCacheStore.getState();
  profileIds.forEach((id) => cache.invalidate(contentCacheKey(id, "Mod")));
  await useProfileStore.getState().fetchProfiles();
  const { openProfileId, triggerRefresh } = useAppDragDropStore.getState();
  if (openProfileId && profileIds.includes(openProfileId)) triggerRefresh(ContentType.Mod);
}

export const useSharedPacksStore = create<SharedPacksState>((set, get) => ({
  packs: [],
  sync: async () => {
    try {
      const { packs, updated } = await syncSharedPacks();
      const known = new Set(get().packs.map((pack) => pack.id));
      set({ packs });
      for (const pack of packs.filter((pack) => isInvitation(pack) && !known.has(pack.id))) {
        toast.success(i18n.t("shared_packs.invited", { name: invitationFrom(pack), pack: pack.name }));
      }
      for (const profile of updated) {
        toast.success(i18n.t("shared_packs.updated", { name: profile.name, count: profile.changes }));
      }
      if (updated.length > 0) await showNewMods(updated.map((profile) => profile.profileId));
    } catch (error) {
      log("warn", `[SharedPacks] Sync failed: ${JSON.stringify(error)}`);
    }
  },
  clear: () => set({ packs: [] }),
}));

export const packsWithoutProfile = (packs: SharedPack[]) => packs.filter((pack) => !pack.profileId);
