import { describe, expect, it } from "vitest";
import { createEmptyAppData, type Receipt } from "./finance-data";
import { buildPdf, buildZip, crc32, monthlyExportBase, monthlyPdfLines, monthlyReceiptsCsv, monthlySummaryCsv, pdfText } from "./monthly-export";
import { buildReport } from "./reports";

const receipt = (id: string, date: string, amount: number, vendor = "Lidl"): Receipt => ({
  id, date, amount, vendor, category: "Alimente",
  lines: [{ label: "Lapte 1L", category: "Alimente", amount }],
} as Receipt);

const dataWith = () => {
  const data = createEmptyAppData();
  data.receipts = [receipt("a", "2026-12-03", 50), receipt("b", "2026-12-20", 70, "Kaufland"), receipt("c", "2026-11-05", 999)];
  return data;
};

describe("exportul lunar", () => {
  it("numele pachetului vine din luna exportată", () => {
    expect(monthlyExportBase("2026-12-15")).toBe("bonai-2026-12");
  });

  it("CSV-ul de bonuri ia doar luna cerută, linie cu linie", () => {
    const csv = monthlyReceiptsCsv(dataWith(), "2026-12-15");
    expect(csv).toContain("Lapte 1L");
    expect(csv).toContain("2026-12-03");
    expect(csv).not.toContain("2026-11-05");
    expect(csv.split("\n")).toHaveLength(3); // antet + 2 bonuri din decembrie
  });

  it("CSV-ul de sumar are totalul lunii", () => {
    const report = buildReport(dataWith(), "month", "2026-12-15");
    const csv = monthlySummaryCsv(report);
    expect(csv).toContain("Cumpărături");
    expect(csv).toContain("120");
  });

  it("liniile PDF spun povestea lunii", () => {
    const lines = monthlyPdfLines(dataWith(), "2026-12-15");
    expect(lines[0]).toContain("Raport lunar");
    expect(lines.join("\n")).toContain("Cumpărături:");
  });

  it("PDF-ul e un document valid la suprafață, cu diacriticele mapate", async () => {
    expect(pdfText("Școală țără")).toBe("\u00AAcoal\u00E3 \u00FE\u00E3r\u00E3");
    const blob = buildPdf(["BonAI — Raport", "Linia a doua"]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const head = String.fromCharCode(...bytes.slice(0, 8));
    expect(head).toBe("%PDF-1.4");
    const tail = String.fromCharCode(...bytes.slice(-5));
    expect(tail).toBe("%%EOF");
  });

  it("ZIP-ul scris local are structura corectă și CRC-ul bun", async () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    const blob = buildZip([{ name: "a.txt", data: new TextEncoder().encode("salut") }, { name: "b.csv", data: new TextEncoder().encode("1,2") }]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50); // local file header
    expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50); // end of central directory
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("a.txt");
    expect(text).toContain("salut");
  });
});
