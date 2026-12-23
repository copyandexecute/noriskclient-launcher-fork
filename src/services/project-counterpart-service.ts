import { ModPlatform, UnifiedProjectType, type UnifiedModSearchResult, type UnifiedProjectDetails } from "../types/unified";
import { hasSameName, plainTitle, shareAuthor } from "../utils/project-counterpart";
import { CurseForgeService } from "./curseforge-service";
import { ModrinthService } from "./modrinth-service";
import UnifiedService from "./unified-service";

const PROJECT_TYPES: Record<string, UnifiedProjectType> = {
  mod: UnifiedProjectType.Mod,
  modpack: UnifiedProjectType.Modpack,
  resourcepack: UnifiedProjectType.ResourcePack,
  shader: UnifiedProjectType.Shader,
  datapack: UnifiedProjectType.Datapack,
};

export function otherPlatform(platform: ModPlatform): ModPlatform {
  return platform === ModPlatform.Modrinth ? ModPlatform.CurseForge : ModPlatform.Modrinth;
}

async function loadAuthors(candidate: UnifiedModSearchResult): Promise<string[]> {
  if (candidate.source === ModPlatform.Modrinth) {
    const members = await ModrinthService.getProjectMembers(candidate.project_id);
    return [candidate.author, ...members.map((member) => member.user.username)];
  }
  const { data } = await CurseForgeService.getModsByIds([Number(candidate.project_id)]);
  return data.flatMap((mod) => mod.authors.map((author) => author.name));
}

export async function findCounterpart(project: UnifiedProjectDetails): Promise<UnifiedModSearchResult | null> {
  const { results } = await UnifiedService.searchMods({
    query: plainTitle(project.title),
    source: otherPlatform(project.source),
    project_type: PROJECT_TYPES[project.project_type] ?? UnifiedProjectType.Mod,
    limit: 20,
  });
  const authors = [project.author, ...project.team_members.map((member) => member.username)];
  for (const candidate of results.filter((result) => hasSameName(project, result))) {
    if (shareAuthor(authors, await loadAuthors(candidate))) return candidate;
  }
  return null;
}
