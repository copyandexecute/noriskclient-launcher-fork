export const CAPE_TAGS_FLAG = "launcher.cape-tags";

export const CAPE_TAGS = [
  "anime",
  "nature",
  "animals",
  "cars",
  "space",
  "gaming",
  "art",
  "dark",
  "cute",
  "seasonal",
] as const;

export type CapeTag = (typeof CAPE_TAGS)[number];

export const MAX_TAGS_PER_CAPE = 3;

export const capeTagLabelKey = (tag: CapeTag): string => `capes.tags.${tag}`;

export function findCapeTag(term: string, labelOf: (tag: CapeTag) => string): CapeTag | undefined {
  const wanted = term.trim().toLowerCase();
  return CAPE_TAGS.find((tag) => tag === wanted || labelOf(tag).toLowerCase() === wanted);
}

export function toggleCapeTag(selected: CapeTag[], tag: CapeTag): CapeTag[] {
  if (selected.includes(tag)) return selected.filter((other) => other !== tag);
  return selected.length < MAX_TAGS_PER_CAPE ? [...selected, tag] : selected;
}

export function knownCapeTags(tags: string[] | undefined): CapeTag[] {
  return CAPE_TAGS.filter((tag) => tags?.includes(tag));
}
