import type { OwnShare } from "../services/share-service";

export interface SharedScreenshot {
  slug: string;
  title: string | null;
  pageUrl: string;
  createdAt: number;
  expiresAt: number | null;
  url: string;
  previewUrl: string;
}

export function sharedScreenshots(shares: OwnShare[]): SharedScreenshot[] {
  return shares
    .flatMap(({ slug, title, pageUrl, createdAt, expiresAt, media }) => {
      const image = media[0]?.kind === "image" ? media[0] : null;
      if (!image) return [];
      return {
        slug,
        title: title ?? null,
        pageUrl,
        createdAt,
        expiresAt: expiresAt ?? null,
        url: image.url,
        previewUrl: image.previewUrl ?? image.url,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}
