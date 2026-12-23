import { invoke } from "@tauri-apps/api/core";
import type { SharedPackSync } from "../types/shared-packs";

export const syncSharedPacks = () => invoke<SharedPackSync>("sync_shared_packs");
export const shareProfileAsPack = (profileId: string) => invoke<void>("share_profile_as_pack", { profileId });
export const inviteToSharedPack = (packId: string, username: string) => invoke<void>("invite_to_shared_pack", { packId, username });
export const acceptSharedPack = (packId: string) => invoke<string>("accept_shared_pack", { packId });
export const removeSharedPackMember = (packId: string, member: string) =>
  invoke<void>("remove_shared_pack_member", { packId, member });
export const deleteSharedPack = (packId: string) => invoke<void>("delete_shared_pack", { packId });
