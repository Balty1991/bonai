/**
 * Coada locală de bonuri (Lot 2, runda 2).
 *
 * Până acum, la cotă Gemini plină sau fără rețea, utilizatorul primea un mesaj
 * corect, dar bonul se pierdea: trebuia scanat din nou de mână. Acum bonul
 * nereușit intră în coadă, cu stare vizibilă, și se recitește singur când
 * revine cota sau rețeaua.
 *
 * Confidențialitate: regula aplicației rămâne „poza nu se păstrează". Singura
 * excepție e coada: poza unui bon NECITIT rămâne doar pe telefon, în coadă,
 * până e citit sau până îl șterge utilizatorul din panou. Cache-ul de citiri
 * nu ține poze deloc — ține amprenta (hash) și rezultatul structurat, ca
 * același bon scanat de două ori să nu mai plece a doua oară la Gemini.
 */
import type { ScannedReceipt } from "./receipt-scan";

export const RECEIPT_QUEUE_KEY = "bonai.receiptQueue.v1";
export const RECEIPT_CACHE_KEY = "bonai.receiptCache.v1";
/** Câte citiri reușite ține minte cache-ul (cele mai noi). */
export const RECEIPT_CACHE_MAX = 30;
/** După atâtea încercări eșuate, bonul rămâne „eșuat" până îl reîncearcă omul. */
export const RECEIPT_QUEUE_MAX_ATTEMPTS = 3;

export type ReceiptQueueStatus = "pending" | "reading" | "done" | "failed";

export type QueuedReceipt = {
  id: string;
  createdAt: number;
  /** Amprenta imaginilor (vezi hashReceiptImages); cheia cache-ului și a deduplicării. */
  hash: string;
  images: Array<{ data: string; mimeType: string }>;
  categories: string[];
  receiptCount: number;
  roomId?: string;
  status: ReceiptQueueStatus;
  attempts: number;
  lastError?: string;
  result?: ScannedReceipt;
};

type CacheEntry = { hash: string; at: number; receipt: ScannedReceipt };

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const defaultStorage = (): StorageLike | undefined => {
  try { return typeof localStorage !== "undefined" ? localStorage : undefined; } catch { return undefined; }
};

/** Amprenta imaginilor unui bon: SHA-256 peste datele pozelor, cu rezervă FNV-1a unde subtle lipsește. */
export async function hashReceiptImages(images: Array<{ data: string; mimeType: string }>): Promise<string> {
  const joined = images.map((image) => `${image.mimeType}:${image.data}`).join("|");
  try {
    const subtle = globalThis.crypto?.subtle;
    if (subtle) {
      const digest = await subtle.digest("SHA-256", new TextEncoder().encode(joined));
      return `sha256:${Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
    }
  } catch { /* cădem pe amprenta simplă */ }
  let h1 = 0x811c9dc5;
  for (let i = 0; i < joined.length; i++) { h1 ^= joined.charCodeAt(i); h1 = Math.imul(h1, 0x01000193); }
  return `fnv1a:${(h1 >>> 0).toString(16)}:${joined.length}`;
}

// ---- Starea cozii (cu abonare, pentru React) ----

let queueCache: QueuedReceipt[] | undefined;
const listeners = new Set<() => void>();

export function subscribeReceiptQueue(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function emitQueueChanged() { listeners.forEach((listener) => listener()); }

export function loadReceiptQueue(storage: StorageLike | undefined = defaultStorage()): QueuedReceipt[] {
  if (queueCache) return queueCache;
  let items: QueuedReceipt[] = [];
  try {
    const raw = storage?.getItem(RECEIPT_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) as QueuedReceipt[] : [];
    if (Array.isArray(parsed)) items = parsed.filter((item) => item && typeof item.id === "string" && Array.isArray(item.images));
  } catch { items = []; }
  // O citire întreruptă de închiderea aplicației nu rămâne blocată pe „reading".
  queueCache = items.map((item) => (item.status === "reading" ? { ...item, status: "pending" as const } : item));
  return queueCache;
}

export function saveReceiptQueue(items: QueuedReceipt[], storage: StorageLike | undefined = defaultStorage()): void {
  queueCache = items;
  try { storage?.setItem(RECEIPT_QUEUE_KEY, JSON.stringify(items)); } catch { /* coada rămâne în memorie până la închidere */ }
  emitQueueChanged();
}

/** Adaugă un bon în coadă; același bon (aceeași amprentă) nu intră de două ori. */
export async function enqueueReceipt(
  input: { images: Array<{ data: string; mimeType: string }>; categories: string[]; receiptCount: number; roomId?: string },
  storage: StorageLike | undefined = defaultStorage(),
): Promise<QueuedReceipt> {
  const hash = await hashReceiptImages(input.images);
  const items = loadReceiptQueue(storage);
  const existing = items.find((item) => item.hash === hash && item.status !== "done");
  if (existing) return existing;
  const done = items.find((item) => item.hash === hash && item.status === "done");
  if (done) return done;
  const item: QueuedReceipt = {
    id: `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    hash,
    images: input.images,
    categories: input.categories,
    receiptCount: input.receiptCount,
    ...(input.roomId ? { roomId: input.roomId } : {}),
    status: "pending",
    attempts: 0,
  };
  saveReceiptQueue([...items, item], storage);
  return item;
}

export function removeQueuedReceipt(id: string, storage: StorageLike | undefined = defaultStorage()): void {
  saveReceiptQueue(loadReceiptQueue(storage).filter((item) => item.id !== id), storage);
}

export function retryQueuedReceipt(id: string, storage: StorageLike | undefined = defaultStorage()): void {
  saveReceiptQueue(loadReceiptQueue(storage).map((item) => (item.id === id ? { ...item, status: "pending" as const, attempts: 0, lastError: undefined } : item)), storage);
}

// ---- Cache-ul de citiri (amprentă → rezultat; fără poze) ----

function loadCache(storage: StorageLike | undefined): CacheEntry[] {
  try {
    const raw = storage?.getItem(RECEIPT_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) as CacheEntry[] : [];
    return Array.isArray(parsed) ? parsed.filter((entry) => entry && typeof entry.hash === "string" && entry.receipt) : [];
  } catch { return []; }
}

export function getCachedReceipt(hash: string, storage: StorageLike | undefined = defaultStorage()): ScannedReceipt | undefined {
  return loadCache(storage).find((entry) => entry.hash === hash)?.receipt;
}

export function putCachedReceipt(hash: string, receipt: ScannedReceipt, storage: StorageLike | undefined = defaultStorage()): void {
  const entries = [{ hash, at: Date.now(), receipt }, ...loadCache(storage).filter((entry) => entry.hash !== hash)].slice(0, RECEIPT_CACHE_MAX);
  try { storage?.setItem(RECEIPT_CACHE_KEY, JSON.stringify(entries)); } catch { /* fără cache: următoarea scanare identică pleacă din nou la server */ }
}

// ---- Procesarea cozii ----

export type ReceiptQueueScan = (images: Array<{ data: string; mimeType: string }>, categories: string[], context: { receiptCount?: number; roomId?: string }) => Promise<ScannedReceipt>;

const isQuotaError = (error: unknown): boolean => {
  const e = error as { code?: string; name?: string } | undefined;
  return e?.code === "ai_quota" || e?.name === "AiQuotaError";
};

let processing = false;

/**
 * Citește bonurile din coadă, în ordine. La cotă plină se oprește din prima:
 * restul rămân „în așteptare" pentru următoarea revenire a cotei, nu eșuate.
 */
export async function processReceiptQueue(deps: { scan: ReceiptQueueScan; storage?: StorageLike; maxAttempts?: number }): Promise<QueuedReceipt[]> {
  if (processing) return loadReceiptQueue(deps.storage);
  processing = true;
  try {
    const maxAttempts = deps.maxAttempts ?? RECEIPT_QUEUE_MAX_ATTEMPTS;
    let items = loadReceiptQueue(deps.storage);
    for (const queued of items) {
      if (queued.status === "done") continue;
      if (queued.status === "failed" && queued.attempts >= maxAttempts) continue;
      if (queued.status !== "pending" && queued.status !== "failed") continue;
      const cached = getCachedReceipt(queued.hash, deps.storage);
      if (cached) {
        items = items.map((item) => (item.id === queued.id ? { ...item, status: "done" as const, result: cached, lastError: undefined } : item));
        saveReceiptQueue(items, deps.storage);
        continue;
      }
      items = items.map((item) => (item.id === queued.id ? { ...item, status: "reading" as const } : item));
      saveReceiptQueue(items, deps.storage);
      try {
        const receipt = await deps.scan(queued.images, queued.categories, { receiptCount: queued.receiptCount, ...(queued.roomId ? { roomId: queued.roomId } : {}) });
        putCachedReceipt(queued.hash, receipt, deps.storage);
        items = items.map((item) => (item.id === queued.id ? { ...item, status: "done" as const, result: receipt, attempts: item.attempts + 1, lastError: undefined } : item));
        saveReceiptQueue(items, deps.storage);
      } catch (error) {
        if (isQuotaError(error)) {
          items = items.map((item) => (item.id === queued.id ? { ...item, status: "pending" as const, lastError: error instanceof Error ? error.message : undefined } : item));
          saveReceiptQueue(items, deps.storage);
          break;
        }
        items = items.map((item) => (item.id === queued.id ? { ...item, status: "failed" as const, attempts: item.attempts + 1, lastError: error instanceof Error ? error.message : undefined } : item));
        saveReceiptQueue(items, deps.storage);
      }
    }
    return loadReceiptQueue(deps.storage);
  } finally {
    processing = false;
  }
}
