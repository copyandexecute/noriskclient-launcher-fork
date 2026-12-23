export interface ProjectIdentity {
  title: string;
  slug: string;
}

const MIN_PARTIAL_NAME_LENGTH = 5;

export function plainTitle(title: string): string {
  const plain = title
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return plain || title;
}

function normalizeAuthor(name: string): string {
  const letters = name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return letters.replace(/\d+$/, "") || letters;
}

function isSameAuthor(a: string, b: string): boolean {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short === long || (short.length >= MIN_PARTIAL_NAME_LENGTH && long.includes(short));
}

export function hasSameName(a: ProjectIdentity, b: ProjectIdentity): boolean {
  return (
    a.slug.toLowerCase() === b.slug.toLowerCase() ||
    plainTitle(a.title).toLowerCase() === plainTitle(b.title).toLowerCase()
  );
}

export function shareAuthor(a: string[], b: string[]): boolean {
  const names = a.map(normalizeAuthor).filter(Boolean);
  const others = b.map(normalizeAuthor).filter(Boolean);
  return names.some((name) => others.some((other) => isSameAuthor(name, other)));
}
