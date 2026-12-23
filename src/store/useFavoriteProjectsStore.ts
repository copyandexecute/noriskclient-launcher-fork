import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ModrinthProjectType } from "../types/modrinth";
import type { ModPlatform, UnifiedModSearchResult } from "../types/unified";

export interface FavoriteProject {
  projectType: ModrinthProjectType;
  project: UnifiedModSearchResult;
}

interface FavoriteProjectsState {
  favorites: FavoriteProject[];
  toggleFavorite: (
    project: UnifiedModSearchResult,
    projectType: ModrinthProjectType,
  ) => void;
}

const STORAGE_KEY = "norisk-favorite-projects";

function isSameProject(a: UnifiedModSearchResult, b: UnifiedModSearchResult) {
  return a.source === b.source && a.project_id === b.project_id;
}

export function isFavoriteProject(
  favorites: FavoriteProject[],
  project: UnifiedModSearchResult,
): boolean {
  return favorites.some((favorite) => isSameProject(favorite.project, project));
}

export function findFavoriteProjects(
  favorites: FavoriteProject[],
  source: ModPlatform,
  projectType: ModrinthProjectType,
  searchTerm: string,
): UnifiedModSearchResult[] {
  const term = searchTerm.trim().toLowerCase();
  return favorites
    .filter(
      (favorite) =>
        favorite.projectType === projectType &&
        favorite.project.source === source &&
        favorite.project.title.toLowerCase().includes(term),
    )
    .map((favorite) => favorite.project);
}

export const useFavoriteProjectsStore = create<FavoriteProjectsState>()(
  persist(
    (set) => ({
      favorites: [],

      toggleFavorite: (project, projectType) =>
        set(({ favorites }) => ({
          favorites: isFavoriteProject(favorites, project)
            ? favorites.filter(
                (favorite) => !isSameProject(favorite.project, project),
              )
            : [{ projectType, project }, ...favorites],
        })),
    }),
    { name: STORAGE_KEY },
  ),
);
