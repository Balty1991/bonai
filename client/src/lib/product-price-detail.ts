/**
 * Ecranul unic de istoric de prețuri al unui produs (Lot 4d): într-un singur loc,
 * cronologia cumpărărilor proprii între magazine (din price-history) și, separat
 * etichetat, prețurile comunității din oraș (din community-prices, doar dacă
 * utilizatorul participă). Cele două nu se amestecă: ale tale sunt prețuri pe
 * bucată de pe bonuri; ale comunității sunt prețuri pe unitate (kg/l/buc).
 */
import type { AppData } from "./finance-data";
import { productPriceHistories, type PriceObservation, type ProductPriceHistory } from "./price-history";
import { productObservations } from "./personal-inflation";
import { communityOutside, readCommunityCache } from "./community-prices";

export type CommunityPriceLine = { per: string; vendor: string; price: number };

export type ProductPriceDetail = {
  history: ProductPriceHistory;
  /** Cumpărările proprii, cele mai noi întâi. */
  timeline: PriceObservation[];
  /** Cel mai mic preț al comunității, pe unitate și magazin; gol fără participare sau fără date. */
  community: CommunityPriceLine[];
  communityCity?: string;
};

type CommunityCacheLike = Parameters<typeof communityOutside>[0];

export function productPriceDetail(data: AppData, key: string, cache: CommunityCacheLike = readCommunityCache()): ProductPriceDetail | undefined {
  const history = productPriceHistories(data, { minObservations: 1 }).find((item) => item.key === key);
  if (!history) return undefined;
  const timeline = [...history.observations].sort((a, b) => b.date.localeCompare(a.date) || b.receiptId.localeCompare(a.receiptId));
  const community: CommunityPriceLine[] = [];
  let communityCity: string | undefined;
  if (cache) {
    communityCity = cache.city;
    const { outside, vendors } = communityOutside(cache);
    if (outside) {
      const pers = Array.from(new Set(productObservations(data).filter((item) => item.key === key).map((item) => item.per)));
      for (const per of pers) {
        for (const vendor of vendors) {
          const price = outside(key, per, vendor);
          if (price && price > 0) community.push({ per, vendor, price });
        }
      }
      community.sort((a, b) => a.price - b.price);
    }
  }
  return { history, timeline, community, communityCity };
}
