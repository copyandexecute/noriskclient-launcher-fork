export type Vec3 = [number, number, number];
export type Role = "owner" | "builder" | "guest";

export interface HideoutListing {
  id: string;
  name: string;
  players: number;
  theme: string;
  version: number;
}

export interface BlockState {
  state: string;
  collides: boolean;
  full: boolean;
  fluid: boolean;
  light: number;
}

export interface Piece {
  key: number;
  kind: string;
  at: Vec3;
  turn: number;
}

export interface Sign {
  at: Vec3;
  front: string[];
  back: string[];
}

export interface FurnitureKind {
  id: string;
  names: Record<string, string>;
  cells: Vec3[];
  solid: boolean;
  seats: Vec3[];
  action: "none" | "radio" | "tic_tac_toe";
}

export interface Catalog {
  pack: string;
  furniture: FurnitureKind[];
}

export interface LivePlayer {
  entity: number;
  id: string;
  name: string;
  role: Role;
  at: Vec3;
  yaw: number;
  sitting: boolean;
  sneaking: boolean;
}

export type ServerMessage =
  | { type: "entered"; you: number | null; role: Role | null; players: LivePlayer[] }
  | { type: "joined"; player: LivePlayer }
  | { type: "left"; entity: number }
  | { type: "moved"; players: [number, number, number, number, number][] }
  | { type: "pose"; entity: number; sitting: boolean; sneaking: boolean; at?: Vec3 }
  | { type: "place"; at: Vec3; yaw: number }
  | { type: "blocks"; blocks: [number, number, number, BlockState][] }
  | { type: "furniture"; piece: Piece }
  | { type: "furniture_gone"; key: number }
  | { type: "sign"; sign: Sign }
  | { type: "chat"; entity: number; name: string; role: Role; text: string }
  | { type: "info"; text: string }
  | { type: "hint"; text: string }
  | { type: "time"; time: number }
  | { type: "refused"; text: string };

export type ClientMessage =
  | { type: "move"; at: Vec3; yaw: number }
  | { type: "chat"; text: string }
  | { type: "visit"; hideout: string | null }
  | { type: "use"; key: number }
  | { type: "touch"; at: Vec3 }
  | { type: "stand" }
  | { type: "sneak"; sneaking: boolean };

export type FirstMessage =
  | { type: "watch"; hideout: string }
  | { type: "hello"; ticket?: string; name?: string; language: string; visit: string | null };
