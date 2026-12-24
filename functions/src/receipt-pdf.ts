/**
 * Bonul ca PDF (Runda 3, 24 dec. 2026): e-bonul descărcat din e-mail sau partajat
 * din WhatsApp/Gmail ajunge la citire ca fișier, nu ca poză. Îl citește doar
 * Gemini (acceptă PDF direct); Claude și Groq primesc doar imagini, deci un PDF
 * nu are voie să ajungă la ele — rutarea se face în readReceipt, aici stau doar
 * regulile de validare, pure și testabile:
 *  - tipul declarat trebuie să fie application/pdf, iar conținutul să înceapă cu %PDF-;
 *  - mărimea e plafonată (același ordin ca o poză mare);
 *  - numărul de pagini e plafonat — bonul are 1–2 pagini, nu trimitem documente întregi la model.
 */

export const RECEIPT_PDF_MIME = "application/pdf";
/** Caractere base64 (≈4,1 MB de fișier), același plafon ca RECEIPT_IMAGE_MAX. */
export const RECEIPT_PDF_MAX_BASE64 = 5_500_000;
/** Sub pragul ăsta nu poate fi un PDF de bon întreg: e un fișier tăiat la trimitere. */
export const RECEIPT_PDF_MIN_BASE64 = 2_000;
export const RECEIPT_PDF_PAGES_MAX = 3;

export type ReceiptPdfCheck =
  | { ok: true; pages: number }
  | { ok: false; reason: "too_small" | "too_big" | "not_pdf" | "too_many_pages"; pages?: number };

/**
 * Câte pagini declară PDF-ul. Numărăm obiectele de pagină (`/Type /Page`, fără
 * `/Pages`) și, separat, `/Count`-ul din arborele de pagini; luăm maximul, ca un
 * PDF cu pagini puține dar arbore umflat să nu treacă. PDF-urile cu fluxuri de
 * obiecte comprimate pot ascunde obiectele: atunci numărul iese 0 și tratăm
 * fișierul ca o pagină (Gemini îl deschide oricum și vede paginile reale;
 * plafonul de mărime rămâne protecția tare).
 */
export function pdfPageCount(dataBase64: string): number {
  let bytes: Buffer;
  try {
    bytes = Buffer.from(dataBase64, "base64");
  } catch {
    return 0;
  }
  const text = bytes.toString("latin1");
  const objects = (text.match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
  let declared = 0;
  for (const match of text.matchAll(/\/Count\s+(\d+)/g)) {
    const value = Number(match[1]);
    if (Number.isFinite(value) && value > declared && value < 10_000) declared = value;
  }
  return Math.max(objects, declared);
}

/** Validarea completă a unui PDF de bon, înainte să plece la model. */
export function validateReceiptPdf(dataBase64: string): ReceiptPdfCheck {
  if (typeof dataBase64 !== "string" || dataBase64.length < RECEIPT_PDF_MIN_BASE64) return { ok: false, reason: "too_small" };
  if (dataBase64.length > RECEIPT_PDF_MAX_BASE64) return { ok: false, reason: "too_big" };
  if (!/^[A-Za-z0-9+/=\s]+$/.test(dataBase64.slice(0, 4000))) return { ok: false, reason: "not_pdf" };
  let head: string;
  try {
    head = Buffer.from(dataBase64.slice(0, 64), "base64").toString("latin1");
  } catch {
    return { ok: false, reason: "not_pdf" };
  }
  if (!head.startsWith("%PDF-")) return { ok: false, reason: "not_pdf" };
  const pages = pdfPageCount(dataBase64);
  if (pages > RECEIPT_PDF_PAGES_MAX) return { ok: false, reason: "too_many_pages", pages };
  return { ok: true, pages: Math.max(1, pages) };
}
