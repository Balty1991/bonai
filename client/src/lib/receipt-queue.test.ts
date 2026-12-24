import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  enqueueReceipt,
  getCachedReceipt,
  hashReceiptImages,
  loadReceiptQueue,
  processReceiptQueue,
  putCachedReceipt,
  RECEIPT_CACHE_KEY,
  RECEIPT_QUEUE_KEY,
  removeQueuedReceipt,
  retryQueuedReceipt,
  saveReceiptQueue,
  type QueuedReceipt,
} from "./receipt-queue";
import type { ScannedReceipt } from "./receipt-scan";

const storage = () => {
  const store = new Map<string, string>();
  return { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
};

const images = [{ data: "aGVsbG8=", mimeType: "image/jpeg" }];
const receipt = (store: string): ScannedReceipt => ({ store, date: "2026-12-24", total: 42, items: [] } as unknown as ScannedReceipt);

beforeEach(() => {
  // Starea din modul e un singleton: o golim între teste prin salvare explicită.
  saveReceiptQueue([], storage());
});

describe("amprenta imaginilor", () => {
  it("e stabilă pentru aceleași poze și diferită pentru altele", async () => {
    const a = await hashReceiptImages(images);
    const b = await hashReceiptImages([{ data: "aGVsbG8=", mimeType: "image/jpeg" }]);
    const c = await hashReceiptImages([{ data: "YWx0YQ==", mimeType: "image/jpeg" }]);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a.length).toBeGreaterThan(10);
  });
});

describe("cache-ul de citiri", () => {
  it("ține rezultatul pe amprentă, fără poze, și îl dă înapoi", () => {
    const s = storage();
    putCachedReceipt("h1", receipt("Lidl"), s);
    expect(getCachedReceipt("h1", s)).toEqual(receipt("Lidl"));
    expect(s.getItem(RECEIPT_CACHE_KEY)).not.toContain("aGVsbG8=");
    expect(getCachedReceipt("altceva", s)).toBeUndefined();
  });
});

describe("coada de bonuri", () => {
  it("adaugă o singură dată același bon și persistă", async () => {
    const s = storage();
    saveReceiptQueue([], s);
    const first = await enqueueReceipt({ images, categories: ["Alimente"], receiptCount: 3 }, s);
    const again = await enqueueReceipt({ images, categories: ["Alimente"], receiptCount: 3 }, s);
    expect(again.id).toBe(first.id);
    expect(loadReceiptQueue(s)).toHaveLength(1);
    expect(s.getItem(RECEIPT_QUEUE_KEY)).toContain(first.id);
  });

  it("citește din coadă și marchează gata, scriind și cache-ul", async () => {
    const s = storage();
    saveReceiptQueue([], s);
    const item = await enqueueReceipt({ images, categories: [], receiptCount: 0 }, s);
    const scan = vi.fn(async () => receipt("Kaufland"));
    const after = await processReceiptQueue({ scan, storage: s });
    const done = after.find((entry) => entry.id === item.id);
    expect(done?.status).toBe("done");
    expect(done?.result?.store).toBe("Kaufland");
    expect(getCachedReceipt(item.hash, s)?.store).toBe("Kaufland");
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it("același bon a doua oară se citește din cache, fără alt apel la server", async () => {
    const s = storage();
    saveReceiptQueue([], s);
    const item = await enqueueReceipt({ images, categories: [], receiptCount: 0 }, s);
    putCachedReceipt(item.hash, receipt("Mega"), s);
    const scan = vi.fn(async () => receipt("Alt"));
    const after = await processReceiptQueue({ scan, storage: s });
    expect(scan).not.toHaveBeenCalled();
    expect(after.find((entry) => entry.id === item.id)?.result?.store).toBe("Mega");
  });

  it("la cotă plină bonul rămâne în așteptare, nu eșuat, și procesarea se oprește", async () => {
    const s = storage();
    saveReceiptQueue([], s);
    const one = await enqueueReceipt({ images, categories: [], receiptCount: 0 }, s);
    const two = await enqueueReceipt({ images: [{ data: "Yg==", mimeType: "image/jpeg" }], categories: [], receiptCount: 0 }, s);
    const quota = Object.assign(new Error("cotă"), { code: "ai_quota" });
    const scan = vi.fn(async () => { throw quota; });
    const after = await processReceiptQueue({ scan, storage: s });
    expect(after.find((entry) => entry.id === one.id)?.status).toBe("pending");
    expect(after.find((entry) => entry.id === two.id)?.status).toBe("pending");
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it("la eroare obișnuită marchează eșuat, iar reîncercarea manuală îl repune în așteptare", async () => {
    const s = storage();
    saveReceiptQueue([], s);
    const item = await enqueueReceipt({ images, categories: [], receiptCount: 0 }, s);
    const scan = vi.fn(async () => { throw new Error("server picat"); });
    let after = await processReceiptQueue({ scan, storage: s });
    expect(after.find((entry) => entry.id === item.id)?.status).toBe("failed");
    retryQueuedReceipt(item.id, s);
    after = loadReceiptQueue(s);
    expect(after.find((entry) => entry.id === item.id)?.status).toBe("pending");
    removeQueuedReceipt(item.id, s);
    expect(loadReceiptQueue(s)).toHaveLength(0);
  });

  it("o citire rămasă pe «reading» la închiderea aplicației revine în așteptare la pornire", async () => {
    const s = storage();
    const stuck: QueuedReceipt = { id: "q-x", createdAt: 1, hash: "h", images, categories: [], receiptCount: 0, status: "reading", attempts: 0 };
    s.setItem(RECEIPT_QUEUE_KEY, JSON.stringify([stuck]));
    vi.resetModules();
    const fresh = await import("./receipt-queue");
    expect(fresh.loadReceiptQueue(s)[0]?.status).toBe("pending");
  });
});
