import { describe, expect, it } from "vitest";
import { createEmptyAppData, type Receipt } from "./finance-data";
import { productPriceDetail } from "./product-price-detail";

const receipt = (id: string, date: string, vendor: string, amount: number): Receipt => ({
  id, date, amount, vendor, category: "Alimente",
  lines: [{ label: "Lapte 1L", category: "Alimente", amount }],
} as Receipt);

describe("ecranul unic de istoric de prețuri", () => {
  it("unește cronologia între magazine, cel mai nou întâi", () => {
    const data = createEmptyAppData();
    data.receipts = [receipt("a", "2026-11-02", "Lidl", 6), receipt("b", "2026-12-02", "Kaufland", 7), receipt("c", "2026-12-10", "Lidl", 6.5)];
    const detail = productPriceDetail(data, "lapte", undefined);
    expect(detail?.timeline.map((item) => item.date)).toEqual(["2026-12-10", "2026-12-02", "2026-11-02"]);
    expect(detail?.history.cheapest?.vendor).toContain("Lidl");
    expect(detail?.history.byVendor).toHaveLength(2);
    expect(detail?.community).toEqual([]);
  });

  it("produsul necunoscut nu produce ecran", () => {
    expect(productPriceDetail(createEmptyAppData(), "nimic", undefined)).toBeUndefined();
  });

  it("prețurile comunității vin separat, pe unitate, din cache-ul orașului", () => {
    const data = createEmptyAppData();
    data.receipts = [receipt("a", "2026-12-02", "Lidl", 6), receipt("b", "2026-12-09", "Lidl", 6.4)];
    const cache = { city: "Cluj", at: Date.now(), prices: { "lapte|buc": { Kaufland: { price: 5.5, n: 4 }, Lidl: { price: 6.1, n: 9 } } } };
    const detail = productPriceDetail(data, "lapte", cache);
    expect(detail?.communityCity).toBe("Cluj");
    expect(detail?.community[0]).toEqual({ per: "buc", vendor: "Kaufland", price: 5.5 });
  });
});
