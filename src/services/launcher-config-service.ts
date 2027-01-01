import { invoke } from "@tauri-apps/api/core";

export const LAUNCHER_CONFIG_SAVED = "launcher-config-saved";
import type { LauncherConfig, MemorySettings } from "../types/launcherConfig";

/**
 * Fetches the current launcher configuration from the backend.
 * @returns A promise that resolves with the LauncherConfig.
 */
export async function getSandboxUnavailableReason(): Promise<string | null> {
  return invoke<string | null>("get_sandbox_unavailable_reason");
}

export const isExperimentalMode = () => invoke<boolean>("is_experimental_mode");

export async function getLauncherConfig(): Promise<LauncherConfig> {
  try {
    const config = await invoke<LauncherConfig>("get_launcher_config");
    return config;
  } catch (error) {
    console.error("[LauncherConfigService] Failed to get launcher config:", error);
    // Consider re-throwing or returning a default/error state depending on desired error handling
    throw error; 
  }
}

/**
 * Saves the provided launcher configuration to the backend.
 * @param config The LauncherConfig object to save.
 * @returns A promise that resolves with the saved (potentially updated) LauncherConfig.
 */
export async function setLauncherConfig(config: LauncherConfig): Promise<LauncherConfig> {
   try {
    // The backend command `set_launcher_config` likely expects the payload under a specific key,
    // often `config` or `newConfig`. Let's ensure it matches the command definition.
    // Assuming the command expects ` { config: new_config_value } ` based on typical patterns.
    // If it's just `new_config`, then it would be `invoke("set_launcher_config", new_config)`
    const updatedConfig = await invoke<LauncherConfig>("set_launcher_config", {
      config: config, // Ensure this matches the argument name in the Rust command handler
    });
    window.dispatchEvent(new CustomEvent<LauncherConfig>(LAUNCHER_CONFIG_SAVED, { detail: updatedConfig }));
    return updatedConfig;
  } catch (error) {
    console.error("[LauncherConfigService] Failed to set launcher config:", error);
    // Consider re-throwing or returning the original config depending on desired error handling
    throw error;
  }
}

/**
 * Fetches the application version from the backend.
 * @returns A promise that resolves with the application version string.
 */
export async function getAppVersion(): Promise<string> {
  try {
    const version = await invoke<string>("get_app_version");
    console.log("[LauncherConfigService] Fetched app version:", version);
    return version;
  } catch (error) {
    console.error("[LauncherConfigService] Failed to get app version:", error);
    throw error;
  }
}

export async function getSharedMemorySettings(isStandardVersion = false): Promise<MemorySettings | null> {
  const { global_memory_settings, use_global_memory } = await getLauncherConfig();
  return isStandardVersion || use_global_memory ? global_memory_settings : null;
}

/**
 * Sets the global memory settings in the launcher configuration.
 * Fetches the current config, updates the memory settings, and saves it back.
 * @param memorySettings The new MemorySettings to save.
 * @returns A promise that resolves when the settings are successfully set.
 * @throws If fetching or setting the config fails.
 */
export async function setGlobalMemorySettings(memorySettings: MemorySettings): Promise<void> {
  console.log(`[LauncherConfigService] Setting global memory settings:`, memorySettings);
  try {
    const currentConfig = await getLauncherConfig();
    const newConfig: LauncherConfig = {
      ...currentConfig,
      global_memory_settings: memorySettings,
    };
    await setLauncherConfig(newConfig);
    console.log("[LauncherConfigService] Successfully set global memory settings.");
  } catch (error) {
    console.error("[LauncherConfigService] Failed to set global memory settings:", error);
    throw error;
  }
}

type GlobalJvmArgs = Pick<LauncherConfig, "use_global_jvm_args" | "global_jvm_args">;

export async function getGlobalJvmArgs(): Promise<GlobalJvmArgs> {
  const { use_global_jvm_args, global_jvm_args } = await getLauncherConfig();
  return { use_global_jvm_args, global_jvm_args };
}

export async function setGlobalJvmArgs(patch: Partial<GlobalJvmArgs>): Promise<void> {
  const currentConfig = await getLauncherConfig();
  await setLauncherConfig({ ...currentConfig, ...patch });
}
