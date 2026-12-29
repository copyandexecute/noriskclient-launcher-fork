const SITE = "https://norisk.gg";

export function clientReleaseUrl(locale: string, version: string): string {
  const prefix = locale === "de" ? "/de" : "";
  return `${SITE}${prefix}/changelogs/client/${version.replace(/\./g, "-")}`;
}

export const releasePublishedAt = (date: string): number => Date.parse(`${date}T12:00:00Z`) || 0;

export const isVideo = (url: string): boolean => /\.(mp4|webm)$/i.test(url);

export function splitReleaseText(text: string): { paragraphs: string[]; bullets: string[] } {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  return {
    paragraphs: lines.filter((line) => !line.startsWith("- ")),
    bullets: lines.filter((line) => line.startsWith("- ")).map((line) => line.slice(2)),
  };
}
