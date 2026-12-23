import type { ModrinthSideSupport } from "../types/modrinth";

export interface ModSides {
  client_side: ModrinthSideSupport;
  server_side: ModrinthSideSupport;
}

const runs = (support: ModrinthSideSupport) => support === "required" || support === "optional";

const SIDE_FILTERS = {
  clientOnly: (sides: ModSides) => runs(sides.client_side) && sides.server_side === "unsupported",
  serverOnly: (sides: ModSides) => runs(sides.server_side) && sides.client_side === "unsupported",
  clientAndServer: (sides: ModSides) => runs(sides.client_side) && runs(sides.server_side),
  forServer: (sides: ModSides) => runs(sides.server_side),
};

export type SideFilterKey = keyof typeof SIDE_FILTERS;

export function isSideFilter(filter: string): filter is SideFilterKey {
  return Object.keys(SIDE_FILTERS).includes(filter);
}

export function matchesSideFilter(filter: SideFilterKey, sides: ModSides | undefined): boolean {
  return !!sides && SIDE_FILTERS[filter](sides);
}
