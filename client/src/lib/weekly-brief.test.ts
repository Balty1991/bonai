import { describe, expect, it } from "vitest";
import { createEmptyAppData, type Receipt } from "./finance-data";
import { buildWeeklyBrief, weeklyBriefNotification } from "./weekly-brief";

const receipt = (id: string, date: string, amount: number, vendor = "Lidl"): Receipt => ({
  id, date, amount, vendor, category: "Alimente",
  lines: [{ label: "Lapte 1L", category: "Alimente", amount }],
} as Receipt);

describe("brief-ul săptămânal", () => {
  it("vorbește despre săptămâna încheiată, nu despre cea în curs", () => {
    const data = createEmptyAppData();
    // 24 dec. 2026 e joi; săptămâna încheiată = 14–20 dec.
    data.receipts = [receipt("a", "2026-12-16", 100), receipt("b", "2026-12-23", 500)];
    const brief = buildWeeklyBrief(data, "2026-12-24");
    expect(brief.from).toBe("2026-12-14");
    expect(brief.to).toBe("2026-12-20");
    expect(brief.shoppingTotal).toBe(100);
    expect(brief.topStore?.label).toContain("Lidl");
    expect(brief.lines[0]).toContain("100");
  });

  it("compară cu săptămâna dinainte când există", () => {
    const data = createEmptyAppData();
    data.receipts = [receipt("a", "2026-12-16", 200), receipt("b", "2026-12-09", 100)];
    const brief = buildWeeklyBrief(data, "2026-12-24");
    expect(brief.previousTotal).toBe(100);
    expect(brief.changePct).toBe(100);
  });

  it("fără date, brief-ul e gol dar valid", () => {
    const brief = buildWeeklyBrief(createEmptyAppData(), "2026-12-24");
    expect(brief.total).toBe(0);
    expect(brief.changePct).toBeUndefined();
    expect(weeklyBriefNotification(brief).title).toContain("Unde s-au dus banii");
  });
});
