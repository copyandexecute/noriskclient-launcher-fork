import { invoke } from "@tauri-apps/api/core";

export type StorageAreaKind = "mods" | "game" | "java" | "clips" | "backups" | "trash" | "other";

export interface FolderSize {
  name: string;
  bytes: number;
}

export interface ProfileFolder {
  profile_id: string;
  names: string[];
  bytes: number;
  folders: FolderSize[];
}

export interface StorageArea {
  kind: StorageAreaKind;
  path: string;
  bytes: number;
}

export interface StorageReport {
  free_bytes: number | null;
  profiles: ProfileFolder[];
  areas: StorageArea[];
}

export async function getStorageReport(): Promise<StorageReport> {
  return invoke<StorageReport>("get_storage_report");
}

export async function emptyTrash(): Promise<number> {
  return invoke<number>("empty_trash");
}
