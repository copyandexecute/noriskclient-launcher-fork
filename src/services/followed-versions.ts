import type { FollowedProject } from "../lib/followed-projects";
import type { UnifiedVersion } from "../types/unified";
import { DATAPACK_LOADER } from "../utils/mod-install";
import UnifiedService from "./unified-service";

type VersionQuery = Pick<FollowedProject, "id" | "source" | "projectType" | "rule">;

export async function loadFollowedVersions({ id, source, projectType, rule }: VersionQuery): Promise<UnifiedVersion[]> {
  const response = await UnifiedService.getModVersions({
    source,
    project_id: id,
    loaders: projectType === "datapack" ? [DATAPACK_LOADER] : undefined,
    game_versions: rule.kind === "gameVersion" ? [rule.gameVersion] : undefined,
  });
  return response.versions;
}
