export type ModrinthServerSort = "popular" | "players" | "newest" | "updated";

export type ModrinthServerContent =
  | { kind: "vanilla"; supported_game_versions: string[]; recommended_game_version: string | null }
  | {
      kind: "modpack";
      project_id: string;
      version_id: string;
      project_name: string | null;
      project_icon: string | null;
    };

export interface ModrinthServer {
  project_id: string;
  slug: string;
  name: string;
  author: string | null;
  summary: string;
  icon_url: string | null;
  categories: string[];
  address: string;
  players_online: number | null;
  players_max: number | null;
  game_versions: string[];
  loaders: string[];
  content: ModrinthServerContent;
}

export interface ModrinthServerPage {
  servers: ModrinthServer[];
  next_offset: number | null;
}
