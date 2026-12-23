import type { ModrinthProject } from "../types/modrinth";

export const CREATOR_NEWS = ["all", "projects", "updates"] as const;

export type CreatorNews = (typeof CREATOR_NEWS)[number];
export type GeneralCreatorRule = CreatorNews | "off";
export type CreatorRule = "general" | CreatorNews;

export interface FollowedCreator {
  id: string;
  name: string;
  avatarUrl: string | null;
  rule: CreatorRule;
  knownUntil: string;
}

const MAX_CHECKED_UPDATES = 20;

const timeOf = (date: string | null): number => (date ? new Date(date).getTime() || 0 : 0);
const releasedAt = (project: ModrinthProject): number => timeOf(project.approved ?? project.published);
const updatedAt = (project: ModrinthProject): number => timeOf(project.updated);

export function creatorNews(creator: FollowedCreator, general: GeneralCreatorRule): GeneralCreatorRule {
  return creator.rule === "general" ? general : creator.rule;
}

export function newestActivity(projects: ModrinthProject[]): string | null {
  const newest = Math.max(0, ...projects.flatMap((project) => [releasedAt(project), updatedAt(project)]));
  return newest > 0 ? new Date(newest).toISOString() : null;
}

export function findActivity(creator: FollowedCreator, projects: ModrinthProject[], general: GeneralCreatorRule) {
  const wanted = creatorNews(creator, general);
  const knownUntil = timeOf(creator.knownUntil);
  const isNew = (project: ModrinthProject) => releasedAt(project) > knownUntil;
  return {
    released: wanted === "all" || wanted === "projects" ? projects.filter(isNew) : [],
    updated:
      wanted === "all" || wanted === "updates"
        ? projects
            .filter((project) => !isNew(project) && updatedAt(project) > knownUntil)
            .sort((a, b) => updatedAt(b) - updatedAt(a))
            .slice(0, MAX_CHECKED_UPDATES)
        : [],
  };
}
