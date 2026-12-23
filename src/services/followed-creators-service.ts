import { findActivity, newestActivity, type FollowedCreator } from "../lib/followed-creators";
import { findNews, toNotice, type FollowedProject, type FollowNotice } from "../lib/followed-projects";
import { useFollowedProjectsStore } from "../store/followed-projects-store";
import type { ModrinthProject } from "../types/modrinth";
import { ModPlatform } from "../types/unified";
import { loadFollowedVersions } from "./followed-versions";
import { ModrinthService } from "./modrinth-service";

function toReleaseNotice(creator: FollowedCreator, project: ModrinthProject): FollowNotice {
  return {
    id: `${ModPlatform.Modrinth}:${project.id}:released`,
    projectId: project.id,
    source: ModPlatform.Modrinth,
    title: project.title,
    projectType: project.project_type,
    creator: creator.name,
    versionNumber: null,
    gameVersion: null,
    createdAt: new Date().toISOString(),
    seen: false,
  };
}

async function findUpdateNotice(creator: FollowedCreator, project: ModrinthProject): Promise<FollowNotice | null> {
  const followed: FollowedProject = {
    id: project.id,
    source: ModPlatform.Modrinth,
    title: project.title,
    projectType: project.project_type,
    iconUrl: project.icon_url,
    rule: { kind: "release" },
    knownUntil: creator.knownUntil,
  };
  const version = findNews(followed, await loadFollowedVersions(followed), "release");
  return version && toNotice(followed, version);
}

export async function findCreatorNotices(creator: FollowedCreator): Promise<FollowNotice[]> {
  const projects = await ModrinthService.getUserProjects(creator.id);
  const { released, updated } = findActivity(creator, projects, useFollowedProjectsStore.getState().generalCreatorRule);
  const notices = released.map((project) => toReleaseNotice(creator, project));
  for (const project of updated) {
    const notice = await findUpdateNotice(creator, project);
    if (notice) notices.push(notice);
  }

  const { creators, reportCreator } = useFollowedProjectsStore.getState();
  if (!creators.includes(creator)) return [];
  return reportCreator(creator.id, newestActivity(projects) ?? creator.knownUntil, notices);
}
