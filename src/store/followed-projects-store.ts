import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  followKey,
  MAX_NOTICES,
  type FollowedProject,
  type FollowNotice,
  type GeneralFollowRule,
} from "../lib/followed-projects";
import type { FollowedCreator, GeneralCreatorRule } from "../lib/followed-creators";
import type { UnifiedVersion } from "../types/unified";

interface FollowedProjectsState {
  projects: FollowedProject[];
  creators: FollowedCreator[];
  notices: FollowNotice[];
  generalRule: GeneralFollowRule;
  generalCreatorRule: GeneralCreatorRule;
  follow: (project: FollowedProject) => void;
  unfollow: (key: string) => void;
  setGeneralRule: (rule: GeneralFollowRule) => void;
  report: (project: FollowedProject, version: UnifiedVersion, notice: FollowNotice) => void;
  followCreator: (creator: FollowedCreator) => void;
  unfollowCreator: (id: string) => void;
  setGeneralCreatorRule: (rule: GeneralCreatorRule) => void;
  reportCreator: (id: string, knownUntil: string, notices: FollowNotice[]) => FollowNotice[];
  markNoticeSeen: (id: string) => void;
  markAllNoticesSeen: () => void;
}

export const useFollowedProjectsStore = create<FollowedProjectsState>()(
  persist(
    (set, get) => ({
      projects: [],
      creators: [],
      notices: [],
      generalRule: "all",
      generalCreatorRule: "all",

      follow: (project) =>
        set((state) => {
          const others = state.projects.filter((entry) => followKey(entry) !== followKey(project));
          return { projects: [project, ...others] };
        }),

      unfollow: (key) =>
        set((state) => ({ projects: state.projects.filter((entry) => followKey(entry) !== key) })),

      setGeneralRule: (generalRule) => set({ generalRule }),

      report: (project, version, notice) =>
        set((state) => {
          const key = followKey(project);
          return {
            projects:
              project.rule.kind === "gameVersion"
                ? state.projects.filter((entry) => followKey(entry) !== key)
                : state.projects.map((entry) =>
                    followKey(entry) === key ? { ...entry, knownUntil: version.date_published } : entry,
                  ),
            notices: [notice, ...state.notices.filter((entry) => entry.id !== notice.id)].slice(0, MAX_NOTICES),
          };
        }),

      followCreator: (creator) =>
        set((state) => ({ creators: [creator, ...state.creators.filter((entry) => entry.id !== creator.id)] })),

      unfollowCreator: (id) => set((state) => ({ creators: state.creators.filter((entry) => entry.id !== id) })),

      setGeneralCreatorRule: (generalCreatorRule) => set({ generalCreatorRule }),

      reportCreator: (id, knownUntil, notices) => {
        const known = new Set(get().notices.map((notice) => notice.id));
        const fresh = notices.filter((notice) => !known.has(notice.id));
        set((state) => ({
          creators: state.creators.map((entry) => (entry.id === id ? { ...entry, knownUntil } : entry)),
          notices: [...fresh, ...state.notices].slice(0, MAX_NOTICES),
        }));
        return fresh;
      },

      markNoticeSeen: (id) =>
        set((state) => ({
          notices: state.notices.map((notice) => (notice.id === id ? { ...notice, seen: true } : notice)),
        })),

      markAllNoticesSeen: () =>
        set((state) => ({ notices: state.notices.map((notice) => ({ ...notice, seen: true })) })),
    }),
    { name: "norisk-followed-projects" },
  ),
);

export const useUnreadNoticeCount = () =>
  useFollowedProjectsStore((state) => state.notices.filter((notice) => !notice.seen).length);
