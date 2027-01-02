import type { CapeReviewState, CosmeticCape, OwnedCapesResponse } from "../types/noriskCapes";

export const OWNED_CAPES_PAGE_SIZE = 250;

const REVIEW_STATE_ORDER: CapeReviewState[] = ["ACCEPTED", "IN_REVIEW", "DENIED"];

type LoadOwnedCapesPage = (page: number, limit: number) => Promise<Partial<OwnedCapesResponse>>;

export async function collectOwnedCapes(loadPage: LoadOwnedCapesPage): Promise<CosmeticCape[]> {
  const capesByState = REVIEW_STATE_ORDER.map(() => new Map<string, CosmeticCape>());

  for (let page = 1; ; page++) {
    const response = await loadPage(page, OWNED_CAPES_PAGE_SIZE);
    const pageByState = REVIEW_STATE_ORDER.map((state) => response[state] ?? []);
    const knownBefore = countCapes(capesByState);

    pageByState.forEach((capes, index) => {
      capes.forEach((cape) => capesByState[index].set(cape._id, cape));
    });

    const isLastPage = pageByState.flat().length < OWNED_CAPES_PAGE_SIZE;
    if (isLastPage || countCapes(capesByState) === knownBefore) {
      return capesByState.flatMap((capes) => [...capes.values()]);
    }
  }
}

const countCapes = (capesByState: Map<string, CosmeticCape>[]): number =>
  capesByState.reduce((count, capes) => count + capes.size, 0);
