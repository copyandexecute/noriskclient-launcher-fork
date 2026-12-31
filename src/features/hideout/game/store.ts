import { create } from "zustand";
import type { Role } from "../protocol";
import type { Usable } from "./usable";

export type Phase = "loading" | "playing" | "reconnecting" | "lost" | "refused" | "failed";

export interface LogEntry {
  id: number;
  name: string | null;
  role: Role | null;
  text: string;
}

export interface Person {
  entity: number;
  id: string;
  name: string;
  role: Role;
}

export interface Reading {
  pages: string[];
  page: number;
  typed: boolean;
}

interface GameState {
  phase: Phase;
  reason: string;
  base: string;
  role: Role | null;
  people: Person[];
  log: LogEntry[];
  hint: { id: number; text: string } | null;
  prompt: Usable["kind"] | "stand" | null;
  reading: Reading | null;
  arrivals: number;
}

const LONGEST_LOG = 80;
let lastId = 0;

export const nextId = () => ++lastId;

const fresh: GameState = {
  phase: "loading",
  reason: "",
  base: "",
  role: null,
  people: [],
  log: [],
  hint: null,
  prompt: null,
  reading: null,
  arrivals: 0,
};

export const useHideoutGame = create<GameState>()(() => fresh);

export const resetGame = () => useHideoutGame.setState(fresh, true);

export function addToLog(entry: Omit<LogEntry, "id">): void {
  useHideoutGame.setState(({ log }) => ({ log: [...log.slice(1 - LONGEST_LOG), { ...entry, id: nextId() }] }));
}

export const readPages = (pages: string[]) => useHideoutGame.setState({ reading: { pages, page: 0, typed: false } });

export const finishTyping = () =>
  useHideoutGame.setState(({ reading }) => ({ reading: reading && { ...reading, typed: true } }));

export function readOn(): void {
  useHideoutGame.setState(({ reading }) => {
    if (!reading) return {};
    if (!reading.typed) return { reading: { ...reading, typed: true } };
    if (reading.page + 1 >= reading.pages.length) return { reading: null };
    return { reading: { ...reading, page: reading.page + 1, typed: false } };
  });
}
