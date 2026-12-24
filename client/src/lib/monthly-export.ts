/**
 * Exportul lunar „pentru familie și cabinet" (Lot 4a): un singur flux care
 * produce pachetul lunii — raportul ca PDF (de citit și de tipărit), bonurile
 * ca CSV (de lucrat în Excel/SAGA) și sumarul ca CSV — fie PDF-ul singur,
 * fie tot pachetul într-un ZIP. Fără dependențe noi: ZIP-ul e scris local
 * (STORE, fără compresie), PDF-ul e generat ca text simplu, cu diacriticele
 * românești mapate pe formele cu sedilă, singurele din codarea PDF de bază.
 */
import type { AppData } from "./finance-data";
import { buildReport, reportTitle, type Report } from "./reports";
import { csvSafe } from "./save-export";
import { saveExport } from "./save-export";

const r2 = (value: number) => Math.round(value * 100) / 100;
const money = (value: number) => `${r2(value).toFixed(2)} lei`;

/** „bonai-2026-12" — numele lunii exportate, la fel în toate fișierele pachetului. */
export function monthlyExportBase(anchor: string): string {
  return `bonai-${anchor.slice(0, 7)}`;
}

/** Bonurile lunii, linie cu linie: data, magazinul, categoria, produsul, suma. */
export function monthlyReceiptsCsv(data: AppData, anchor: string): string {
  const report = buildReport(data, "month", anchor);
  const rows: string[][] = [["Data", "Magazin", "Categorie", "Produs", "Suma (lei)"]];
  const receipts = data.receipts.filter((receipt) => receipt.date >= report.from && receipt.date <= report.to).sort((a, b) => a.date.localeCompare(b.date));
  for (const receipt of receipts) {
    const lines = receipt.lines?.length ? receipt.lines : [{ category: receipt.category, amount: receipt.amount, label: receipt.vendor || "" }];
    for (const line of lines) rows.push([receipt.date, receipt.vendor || "", line.category || "", line.label || "", String(r2(line.amount))]);
  }
  return rows.map((row) => row.map(csvSafe).join(",")).join("\n");
}

/** Sumarul lunii: totaluri, categorii, magazine, produse, plăți fixe. */
export function monthlySummaryCsv(report: Report): string {
  const rows: string[][] = [["Secțiune", "Nume", "Suma (lei)", "Perioada dinainte (lei)", "Număr"]];
  rows.push(["Total", "Cumpărături", String(r2(report.shopping.total)), String(r2(report.shopping.previous)), String(report.shopping.receipts)]);
  for (const row of report.categories) rows.push(["Categorie", row.label, String(r2(row.amount)), String(r2(row.previous)), String(row.count)]);
  for (const row of report.stores) rows.push(["Magazin", row.label, String(r2(row.amount)), String(r2(row.previous)), String(row.count)]);
  for (const row of report.products.slice(0, 50)) rows.push(["Produs", row.label, String(r2(row.amount)), String(r2(row.previous)), String(row.count)]);
  for (const group of report.fixed.groups) rows.push(["Plăți fixe", group.id, String(r2(group.total)), String(r2(group.previous)), String(group.items.length)]);
  rows.push(["Total", "Total general", String(r2(report.total)), "", ""]);
  return rows.map((row) => row.map(csvSafe).join(",")).join("\n");
}

/** Textul raportului, rând cu rând, pentru PDF. */
export function monthlyPdfLines(data: AppData, anchor: string): string[] {
  const report = buildReport(data, "month", anchor);
  const title = reportTitle("month", report.from, report.to);
  const lines = [
    `BonAI — Raport lunar: ${title}`,
    `Perioada: ${report.from} — ${report.to}`,
    "",
    `Cumpărături: ${money(report.shopping.total)} (${report.shopping.receipts} bonuri, ${money(report.shopping.perDay)} pe zi)`,
    `Plăți fixe: ${money(report.fixed.total)}`,
    `Total: ${money(report.total)}`,
    "",
    "Pe categorii:",
  ];
  for (const row of report.categories.slice(0, 12)) lines.push(`  ${row.label}: ${money(row.amount)}`);
  if (report.stores.length) { lines.push("", "Pe magazine:"); for (const row of report.stores.slice(0, 10)) lines.push(`  ${row.label}: ${money(row.amount)} (${row.count} bonuri)`); }
  if (report.products.length) { lines.push("", "Produsele cu cei mai mulți bani:"); for (const row of report.products.slice(0, 10)) lines.push(`  ${row.label}: ${money(row.amount)}`); }
  if (report.fixed.groups.length) { lines.push("", "Plăți fixe:"); for (const group of report.fixed.groups) lines.push(`  ${group.id}: ${money(group.total)}`); }
  lines.push("", "Generat de BonAI, din datele de pe telefon. Sumele sunt cele de pe bonuri și din cheltuielile notate.");
  return lines;
}

// ---- PDF minim (text, pagini A4, Helvetica) ----

/**
 * Textul pentru PDF: caracterele devin direct octeții WinAnsi (un caracter = un octet).
 * Diacriticele cu virgulă dedesubt nu există în codarea de bază; formele cu sedilă da
 * (ş = 0xBA, ţ = 0xFE), iar ă/â/î au codurile lor latin-1 extinse din WinAnsi.
 */
export const pdfText = (text: string): string => text
  .replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")
  .replace(/[ăĂ]/g, (c) => (c === "ă" ? "\u00E3" : "\u00C3"))
  .replace(/[âÂ]/g, (c) => (c === "â" ? "\u00E2" : "\u00C2"))
  .replace(/[îÎ]/g, (c) => (c === "î" ? "\u00EE" : "\u00CE"))
  .replace(/[șş]/g, "\u00BA").replace(/[ȘŞ]/g, "\u00AA")
  .replace(/[țţ]/g, "\u00FE").replace(/[ȚŢ]/g, "\u00DE")
  .replace(/[^\x20-\xFF]/g, "?");

export function buildPdf(lines: string[]): Blob {
  const perPage = 46;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
  if (!pages.length) pages.push([]);
  const objects: string[] = [];
  const pageIds: number[] = [];
  // Obiecte: 1 catalog, 2 pagini, 3 font, apoi perechi pagină+conținut.
  let nextId = 4;
  const pageObjectIds: number[] = [];
  const contentObjectIds: number[] = [];
  for (let i = 0; i < pages.length; i++) { pageObjectIds.push(nextId++); contentObjectIds.push(nextId++); }
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  for (let i = 0; i < pages.length; i++) {
    const stream = ["BT", "/F1 11 Tf", "50 800 Td", "15 TL", ...pages[i].map((line) => `(${pdfText(line)}) Tj T*`), "ET"].join("\n");
    objects[pageObjectIds[i]] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjectIds[i]} 0 R >>`;
    objects[contentObjectIds[i]] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    pageIds.push(pageObjectIds[i]);
  }
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  let out = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let id = 1; id < objects.length; id++) {
    if (!objects[id]) continue;
    offsets[id] = out.length;
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefAt = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) out += `${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  // PDF-ul e binar latin-1: un caracter = un octet.
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return new Blob([bytes], { type: "application/pdf" });
}

// ---- ZIP minim (STORE) ----

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c; }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function buildZip(entries: Array<{ name: string; data: Uint8Array }>): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const u16 = (v: number) => new Uint8Array([v & 0xff, (v >> 8) & 0xff]);
  const u32 = (v: number) => new Uint8Array([v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff]);
  const push = (part: Uint8Array, into: Uint8Array[]) => { into.push(part); return part.length; };
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const local = [u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0x21), u32(crc), u32(entry.data.length), u32(entry.data.length), u16(name.length), u16(0), name, entry.data];
    let localSize = 0; for (const part of local) localSize += push(part, chunks);
    const dir = [u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0x21), u32(crc), u32(entry.data.length), u32(entry.data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name];
    for (const part of dir) push(part, central);
    offset += localSize;
  }
  let centralSize = 0; for (const part of central) centralSize += part.length;
  const all = [...chunks, ...central, u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(centralSize), u32(offset), u16(0)];
  return new Blob(all as BlobPart[], { type: "application/zip" });
}

// ---- Fluxul unic de export ----

/** Pachetul lunii: PDF + cele două CSV-uri, într-un ZIP cu nume clar. */
export async function exportMonthlyPackage(data: AppData, anchor: string): Promise<void> {
  const base = monthlyExportBase(anchor);
  const report = buildReport(data, "month", anchor);
  const encoder = new TextEncoder();
  const zip = buildZip([
    { name: `${base}-raport.pdf`, data: new Uint8Array(await buildPdf(monthlyPdfLines(data, anchor)).arrayBuffer()) },
    { name: `${base}-bonuri.csv`, data: encoder.encode(monthlyReceiptsCsv(data, anchor)) },
    { name: `${base}-sumar.csv`, data: encoder.encode(monthlySummaryCsv(report)) },
  ]);
  await saveExport(`${base}-pentru-familie-si-cabinet.zip`, zip);
}

/** Doar raportul, ca PDF. */
export async function exportMonthlyPdf(data: AppData, anchor: string): Promise<void> {
  await saveExport(`${monthlyExportBase(anchor)}-raport.pdf`, buildPdf(monthlyPdfLines(data, anchor)));
}
