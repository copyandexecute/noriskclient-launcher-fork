export interface ChangelogEntry {
  title: string;
  text: string;
}

const ENTRY = /^- \*\*(.+?)\*\*(?: - (.*))?$/;
const NEW_FEATURES = "New Features";

export function changelogFile(appVersion: string): string {
  return `${appVersion.split("-")[0]}.md`;
}

function entriesOf(section: string): ChangelogEntry[] {
  return section.split(/\r?\n/).flatMap((line) => {
    const [, title, text = ""] = line.trim().match(ENTRY) ?? [];
    return title ? [{ title, text }] : [];
  });
}

export function whatsNew(changelog: string): ChangelogEntry[] {
  const features = changelog.split(/^### /m).find((section) => section.split("\n", 1)[0].includes(NEW_FEATURES));
  return entriesOf(features ?? changelog);
}
