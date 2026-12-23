import type { ModPlatform, UnifiedVersion } from "../types/unified";

export type GeneralFollowRule = "all" | "release" | "off";

export type FollowRule =
  | { kind: "general" }
  | { kind: "all" }
  | { kind: "release" }
  | { kind: "gameVersion"; gameVersion: string };

export interface FollowedProject {
  id: string;
  source: ModPlatform;
  title: string;
  projectType: string;
  iconUrl: string | null;
  rule: FollowRule;
  knownUntil: string;
}

export interface FollowNotice {
  id: string;
  projectId: string;
  source: ModPlatform;
  title: string;
  projectType: string;
  creator?: string;
  versionNumber: string | null;
  gameVersion: string | null;
  createdAt: string;
  seen: boolean;
}

export const MAX_NOTICES = 50;

type ProjectRef = { source: ModPlatform; id: string };

export const followKey = ({ source, id }: ProjectRef): string => `${source}:${id}`;

const publishedAt = (version: UnifiedVersion): number => new Date(version.date_published).getTime() || 0;

export function newestVersion(versions: UnifiedVersion[]): UnifiedVersion | null {
  return versions.reduce<UnifiedVersion | null>(
    (newest, version) => (!newest || publishedAt(version) > publishedAt(newest) ? version : newest),
    null,
  );
}

function effectiveRule(rule: FollowRule, general: GeneralFollowRule): Exclude<FollowRule, { kind: "general" }> | null {
  if (rule.kind !== "general") return rule;
  return general === "off" ? null : { kind: general };
}

export function needsCheck(project: FollowedProject, general: GeneralFollowRule): boolean {
  return effectiveRule(project.rule, general) !== null;
}

export function findNews(
  project: FollowedProject,
  versions: UnifiedVersion[],
  general: GeneralFollowRule,
): UnifiedVersion | null {
  const rule = effectiveRule(project.rule, general);
  if (!rule) return null;
  if (rule.kind === "gameVersion") {
    return newestVersion(versions.filter((version) => version.game_versions.includes(rule.gameVersion)));
  }

  const knownUntil = new Date(project.knownUntil).getTime();
  const fresh = versions.filter((version) => publishedAt(version) > knownUntil);
  return newestVersion(rule.kind === "release" ? fresh.filter((version) => version.release_type === "release") : fresh);
}

export function toNotice(project: FollowedProject, version: UnifiedVersion): FollowNotice {
  return {
    id: `${followKey(project)}:${version.id}`,
    projectId: project.id,
    source: project.source,
    title: project.title,
    projectType: project.projectType,
    versionNumber: version.version_number,
    gameVersion: project.rule.kind === "gameVersion" ? project.rule.gameVersion : null,
    createdAt: new Date().toISOString(),
    seen: false,
  };
}
