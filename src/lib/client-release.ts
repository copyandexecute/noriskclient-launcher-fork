const SITE = "https://norisk.gg";

export function clientReleaseUrl(locale: string, version: string): string {
  const prefix = locale === "de" ? "/de" : "";
  return `${SITE}${prefix}/changelogs/client/${version.replace(/\./g, "-")}`;
}

export const releasePublishedAt = (date: string): number => Date.parse(`${date}T12:00:00Z`) || 0;
