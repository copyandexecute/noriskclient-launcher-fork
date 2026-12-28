import type { Profile } from "../types/profile";

const NRC_GROUP_NAMES = ["nrc", "noriskclient", "norisk client"];

export function isNrcGroup(group: string | null): boolean {
  return !!group && NRC_GROUP_NAMES.includes(group.toLowerCase());
}

export function isInGroup(group: string | null, groupId: string): boolean {
  if (groupId === "all") return true;
  if (groupId === "nrc") return isNrcGroup(group);
  return group?.toLowerCase() === groupId;
}

type PresetFields = Pick<Profile, "id" | "source_standard_profile_id" | "last_played">;

export function splitUnusedPresets<T extends PresetFields>(
  profiles: T[],
  pinnedIds: string[],
  quickStartId: string | null,
): { main: T[]; presets: T[] } {
  const main: T[] = [];
  const presets: T[] = [];
  for (const profile of profiles) {
    const unused =
      !!profile.source_standard_profile_id &&
      !profile.last_played &&
      profile.id !== quickStartId &&
      !pinnedIds.includes(profile.id);
    (unused ? presets : main).push(profile);
  }
  return main.length > 0 ? { main, presets } : { main: presets, presets: [] };
}
