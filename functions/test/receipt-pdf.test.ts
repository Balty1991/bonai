import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pdfPageCount, validateReceiptPdf, RECEIPT_PDF_PAGES_MAX } from "../src/receipt-pdf.js";

const b64 = (text: string) => Buffer.from(text, "latin1").toString("base64");
/** Padding inert, ca fișierul să treacă de pragul minim de mărime fără să schimbe paginile. */
const pad = " ".repeat(2400);

function pdfWithPages(pages: number): string {
  const kids = Array.from({ length: pages }, (_, i) => `${3 + i} 0 R`).join(" ");
  const objects = Array.from({ length: pages }, (_, i) => `${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n`).join("");
  return `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pages} >>\nendobj\n${objects}%%EOF\n${pad}`;
}

describe("validateReceiptPdf", () => {
  it("acceptă un PDF de o pagină", () => {
    const check = validateReceiptPdf(b64(pdfWithPages(1)));
    assert.equal(check.ok, true);
    if (check.ok) assert.equal(check.pages, 1);
  });

  it("acceptă exact plafonul de pagini și refuză peste el", () => {
    assert.equal(validateReceiptPdf(b64(pdfWithPages(RECEIPT_PDF_PAGES_MAX))).ok, true);
    const over = validateReceiptPdf(b64(pdfWithPages(RECEIPT_PDF_PAGES_MAX + 2)));
    assert.equal(over.ok, false);
    if (!over.ok) {
      assert.equal(over.reason, "too_many_pages");
      assert.equal(over.pages, RECEIPT_PDF_PAGES_MAX + 2);
    }
  });

  it("refuză ce nu începe cu %PDF-, chiar dacă tipul declarat e PDF", () => {
    const check = validateReceiptPdf(b64(`\x89PNG\r\n\x1a\n${pad}`));
    assert.equal(check.ok, false);
    if (!check.ok) assert.equal(check.reason, "not_pdf");
  });

  it("refuză fișierul prea mic (tăiat) și pe cel prea mare", () => {
    assert.deepEqual(validateReceiptPdf(b64("%PDF-1.4")), { ok: false, reason: "too_small" });
    const big = validateReceiptPdf("JVBERi0xLjQ" + "A".repeat(5_600_000));
    assert.equal(big.ok, false);
    if (!big.ok) assert.equal(big.reason, "too_big");
  });

  it("numără paginile și din obiecte, când arborele nu declară /Count", () => {
    const noCount = `%PDF-1.4\n3 0 obj\n<< /Type /Page >>\nendobj\n4 0 obj\n<< /Type /Page >>\nendobj\n${pad}`;
    assert.equal(pdfPageCount(b64(noCount)), 2);
  });

  it("un PDF cu obiecte comprimate (0 pagini vizibile) trece ca o pagină, nu e refuzat", () => {
    const compressed = `%PDF-1.5\n1 0 obj\n<< /Type /Catalog >>\nendobj\n${pad}`;
    const check = validateReceiptPdf(b64(compressed));
    assert.equal(check.ok, true);
    if (check.ok) assert.equal(check.pages, 1);
  });
});
