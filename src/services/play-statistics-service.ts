import { invoke } from "@tauri-apps/api/core";
import type { PlayStatistics } from "../types/play-statistics";

export const getPlayStatistics = (): Promise<PlayStatistics> => invoke("get_play_statistics");
