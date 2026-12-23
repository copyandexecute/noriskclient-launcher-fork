export const NORISK_ADDONS_FLAG = "launcher.norisk-addons";

const MODRINTH_PROJECT_ID = /^[A-Za-z0-9]{8}$/;

export function addonProjectIds(value: unknown): string[] {
  const ids = (value as { modrinth_project_ids?: unknown } | null)?.modrinth_project_ids;
  if (!Array.isArray(ids)) return [];
  return [...new Set(ids.filter((id): id is string => typeof id === "string" && MODRINTH_PROJECT_ID.test(id)))];
}
