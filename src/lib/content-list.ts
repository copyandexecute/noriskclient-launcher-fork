export type ContentListFormat = "names" | "files" | "links" | "markdown";

export interface ContentListEntry {
  name: string;
  file: string;
  modrinthId?: string | null;
  curseforgeId?: string | null;
}

function projectLink({ modrinthId, curseforgeId }: ContentListEntry): string | null {
  if (modrinthId) return `https://modrinth.com/project/${modrinthId}`;
  if (curseforgeId) return `https://www.curseforge.com/projects/${curseforgeId}`;
  return null;
}

function formatEntry(entry: ContentListEntry, format: ContentListFormat): string {
  if (format === "names") return entry.name;
  if (format === "files") return entry.file;
  const link = projectLink(entry);
  if (format === "links") return link ?? entry.name;
  const label = entry.name.replace(/[\\[\]]/g, "\\$&");
  return link ? `- [${label}](${link})` : `- ${label}`;
}

export function formatContentList(entries: ContentListEntry[], format: ContentListFormat): string {
  return entries.map((entry) => formatEntry(entry, format)).join("\n");
}
