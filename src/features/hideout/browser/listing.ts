import type { HideoutListing } from "../protocol.ts";

export type SortOrder = "players" | "newest" | "name";

const ORDERS: Record<SortOrder, (a: HideoutListing, b: HideoutListing) => number> = {
  players: (a, b) => b.players - a.players || a.name.localeCompare(b.name),
  newest: (a, b) => b.version - a.version,
  name: (a, b) => a.name.localeCompare(b.name),
};

export function shownHideouts(hideouts: HideoutListing[], search: string, order: SortOrder): HideoutListing[] {
  const wanted = search.trim().toLowerCase();
  return hideouts.filter(({ name }) => name.toLowerCase().includes(wanted)).sort(ORDERS[order]);
}
