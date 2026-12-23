import { invoke } from "@tauri-apps/api/core";

export function getAutostartEnabled(): Promise<boolean | null> {
  return invoke<boolean | null>("get_autostart_enabled");
}

export function setAutostartEnabled(enabled: boolean): Promise<void> {
  return invoke<void>("set_autostart_enabled", { enabled });
}

export function takeStartupProfile(): Promise<string | null> {
  return invoke<string | null>("take_startup_profile");
}
