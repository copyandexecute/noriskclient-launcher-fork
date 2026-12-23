import type { ModPlatform, UnifiedModSearchResult, UnifiedProjectDetails } from "../types/unified";

export interface CollectionItem {
  id: string;
  source: ModPlatform;
  projectType: string;
  title: string;
  description: string;
  author: string;
  iconUrl: string | null;
  gameVersions: string[];
  loaders: string[];
  categories: string[];
  clientSide: string | null;
  serverSide: string | null;
}

export interface Collection {
  id: string;
  name: string;
  items: CollectionItem[];
}

export type ItemRef = Pick<CollectionItem, "id" | "source" | "projectType">;

export interface CollectionFilters {
  search: string;
  projectType: string;
  source: string;
  gameVersion: string;
  loader: string;
  environment: string;
  category: string;
}

export const ALL = "all";

export const NO_FILTERS: CollectionFilters = {
  search: "",
  projectType: ALL,
  source: ALL,
  gameVersion: ALL,
  loader: ALL,
  environment: ALL,
  category: ALL,
};

const LOADERS = new Set(["fabric", "forge", "neoforge", "quilt"]);

export const itemKey = ({ source, id }: Pick<CollectionItem, "source" | "id">): string => `${source}:${id}`;

export function itemFromProject(project: UnifiedProjectDetails): CollectionItem {
  return {
    id: project.id,
    source: project.source,
    projectType: project.project_type,
    title: project.title,
    description: project.description,
    author: project.author,
    iconUrl: project.icon_url,
    gameVersions: project.game_versions,
    loaders: project.loaders.map((loader) => loader.toLowerCase()).filter((loader) => LOADERS.has(loader)),
    categories: project.categories,
    clientSide: project.client_side,
    serverSide: project.server_side,
  };
}

export function itemFromSearch(hit: UnifiedModSearchResult, projectType: string): CollectionItem {
  const categories = hit.categories ?? [];
  return {
    id: hit.project_id,
    source: hit.source,
    projectType,
    title: hit.title,
    description: hit.description,
    author: hit.author,
    iconUrl: hit.icon_url,
    gameVersions: hit.versions ?? [],
    loaders: categories.filter((category) => LOADERS.has(category)),
    categories: categories.filter((category) => !LOADERS.has(category)),
    clientSide: hit.client_side ?? null,
    serverSide: hit.server_side ?? null,
  };
}

function runsOn(item: CollectionItem, environment: string): boolean {
  const support = environment === "client" ? item.clientSide : item.serverSide;
  return support === "required" || support === "optional";
}

export function filterItems(items: CollectionItem[], filters: CollectionFilters): CollectionItem[] {
  const search = filters.search.trim().toLowerCase();
  const matches = (wanted: string, values: string[]) => wanted === ALL || values.includes(wanted);
  return items.filter(
    (item) =>
      (!search || `${item.title} ${item.author}`.toLowerCase().includes(search)) &&
      matches(filters.projectType, [item.projectType]) &&
      matches(filters.source, [item.source]) &&
      matches(filters.gameVersion, item.gameVersions) &&
      matches(filters.loader, item.loaders) &&
      matches(filters.category, item.categories) &&
      (filters.environment === ALL || runsOn(item, filters.environment)),
  );
}

export function valuesOf(items: CollectionItem[], read: (item: CollectionItem) => string[]): string[] {
  return [...new Set(items.flatMap(read))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

function linkOf({ source, id, projectType }: ItemRef): string {
  return source === "CurseForge"
    ? `https://www.curseforge.com/projects/${id}#${projectType}`
    : `https://modrinth.com/${projectType}/${id}`;
}

export function toLinkList(collection: Collection): string {
  return [`# ${collection.name}`, ...collection.items.map((item) => `${item.title}: ${linkOf(item)}`)].join("\n");
}

const MODRINTH_LINK = /https:\/\/modrinth\.com\/(mod|modpack|resourcepack|shader|datapack)\/([\w!@$()`.+,"\-']+)/;
const CURSEFORGE_LINK = /https:\/\/www\.curseforge\.com\/projects\/(\d+)(?:#(mod|modpack|resourcepack|shader|datapack))?/;

export function parseLinkList(text: string): { name: string | null; refs: ItemRef[] } {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const refs = new Map<string, ItemRef>();
  for (const line of lines) {
    const modrinth = MODRINTH_LINK.exec(line);
    const curseforge = CURSEFORGE_LINK.exec(line);
    const ref = modrinth
      ? { source: "Modrinth" as ModPlatform, projectType: modrinth[1], id: modrinth[2] }
      : curseforge && { source: "CurseForge" as ModPlatform, projectType: curseforge[2] ?? "mod", id: curseforge[1] };
    if (ref) refs.set(itemKey(ref), ref);
  }
  const heading = lines.find((line) => line.startsWith("# "));
  return { name: heading ? heading.slice(2).trim() : null, refs: [...refs.values()] };
}
