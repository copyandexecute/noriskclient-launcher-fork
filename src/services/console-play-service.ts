import { invoke } from "@tauri-apps/api/core";

export type ConsolePlayStatus = "waiting" | "found" | "joining" | "sent_on" | "failed";

export interface ConsolePlay {
  address: string;
  status: ConsolePlayStatus;
}

export interface FriendWorld {
  owner: string;
  address: string;
}

export const CONSOLE_PLAY_EVENT = "console_play:state";

export const getConsolePlay = () => invoke<ConsolePlay | null>("get_console_play");

export const startConsolePlay = (address: string) => invoke<void>("start_console_play", { address });

export const resumeConsolePlay = () => invoke<void>("resume_console_play");

export const stopConsolePlay = () => invoke<void>("stop_console_play");

export const getConsolePlayWorlds = () => invoke<FriendWorld[]>("get_console_play_worlds");
