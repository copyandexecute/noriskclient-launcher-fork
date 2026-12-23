import { toast } from "react-hot-toast";
import i18n from "../i18n/i18n";
import {
  findNews,
  followKey,
  needsCheck,
  toNotice,
  type FollowedProject,
  type FollowNotice,
} from "../lib/followed-projects";
import { useFollowedProjectsStore } from "../store/followed-projects-store";
import { creatorNews } from "../lib/followed-creators";
import { findCreatorNotices } from "./followed-creators-service";
import { loadFollowedVersions } from "./followed-versions";

export function noticeText(notice: FollowNotice): string {
  if (notice.creator) return i18n.t("follow.notice.new_project", { title: notice.title, creator: notice.creator });
  return notice.gameVersion
    ? i18n.t("follow.notice.game_version", { title: notice.title, gameVersion: notice.gameVersion })
    : i18n.t("follow.notice.version", { title: notice.title, version: notice.versionNumber });
}

async function findNotice(project: FollowedProject): Promise<FollowNotice | null> {
  const versions = await loadFollowedVersions(project);
  const { projects, generalRule, report } = useFollowedProjectsStore.getState();
  if (!projects.includes(project)) return null;

  const version = findNews(project, versions, generalRule);
  if (!version) return null;
  const notice = toNotice(project, version);
  report(project, version, notice);
  return notice;
}

async function checkAll(): Promise<void> {
  const { projects, creators, generalRule, generalCreatorRule } = useFollowedProjectsStore.getState();
  const found: FollowNotice[] = [];
  for (const project of projects.filter((entry) => needsCheck(entry, generalRule))) {
    try {
      const notice = await findNotice(project);
      if (notice) found.push(notice);
    } catch (error) {
      console.warn(`[FollowedProjects] Could not check ${followKey(project)}:`, error);
    }
  }
  for (const creator of creators.filter((entry) => creatorNews(entry, generalCreatorRule) !== "off")) {
    try {
      found.push(...(await findCreatorNotices(creator)));
    } catch (error) {
      console.warn(`[FollowedProjects] Could not check the creator ${creator.id}:`, error);
    }
  }
  if (found.length === 0) return;
  toast.success(found.length === 1 ? noticeText(found[0]) : i18n.t("follow.notice.several", { count: found.length }));
}

let running: Promise<void> | null = null;

export function checkFollowedProjects(): Promise<void> {
  running ??= checkAll().finally(() => {
    running = null;
  });
  return running;
}
