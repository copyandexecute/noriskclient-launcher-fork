import type { Profile } from "../types/profile";
import type { ModrinthServer } from "../types/modrinth-servers";

export function recommendedVersion({ content, game_versions }: ModrinthServer): string | null {
  if (content.kind === "modpack") return game_versions[0] ?? null;
  return content.recommended_game_version ?? content.supported_game_versions[0] ?? null;
}

export function fitsServer(profile: Pick<Profile, "game_version" | "modpack_info">, { content }: ModrinthServer): boolean {
  if (content.kind === "vanilla") return content.supported_game_versions.includes(profile.game_version);
  const source = profile.modpack_info?.source;
  return source?.source === "modrinth" && source.project_id === content.project_id;
}

export function hasOtherPackVersion(profile: Pick<Profile, "modpack_info">, { content }: ModrinthServer): boolean {
  const source = profile.modpack_info?.source;
  return (
    content.kind === "modpack" &&
    source?.source === "modrinth" &&
    source.project_id === content.project_id &&
    source.version_id !== content.version_id
  );
}

export function fittingProfiles<T extends Pick<Profile, "game_version" | "modpack_info">>(profiles: T[], server: ModrinthServer): T[] {
  const version = recommendedVersion(server);
  const isBestMatch = (profile: T) =>
    server.content.kind === "modpack" ? !hasOtherPackVersion(profile, server) : profile.game_version === version && !profile.modpack_info;
  return profiles
    .filter((profile) => fitsServer(profile, server))
    .sort((a, b) => Number(isBestMatch(b)) - Number(isBestMatch(a)));
}
