import { useEffect, useSyncExternalStore } from "react";
import { CheckCircle2, Clock3, Loader2, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import { t } from "@/lib/i18n";
import { getActiveFamilyRoom } from "@/lib/billing";
import { requestReceiptScan, type ScannedReceipt } from "@/lib/receipt-scan";
import { loadReceiptQueue, processReceiptQueue, removeQueuedReceipt, retryQueuedReceipt, subscribeReceiptQueue, type QueuedReceipt } from "@/lib/receipt-queue";
import type { AppData } from "@/lib/finance-data";

/**
 * Coada de bonuri necitite: starea fiecărui bon e vizibilă, iar citirea se
 * reia singură când revine rețeaua sau cota. Poza rămâne doar pe telefon,
 * în coadă, până e citită sau ștearsă de utilizator.
 */
export function ReceiptQueuePanel({ data, onOpen }: { data: AppData; onOpen: (receipt: ScannedReceipt) => void }) {
  const items = useSyncExternalStore(subscribeReceiptQueue, () => loadReceiptQueue(), () => loadReceiptQueue());

  useEffect(() => {
    const kick = () => { void processReceiptQueue({ scan: (images, categories, context) => requestReceiptScan(images, categories, { ...context, roomId: getActiveFamilyRoom() }) }).catch(() => undefined); };
    kick();
    const onOnline = () => kick();
    window.addEventListener("online", onOnline);
    const timer = window.setInterval(kick, 90_000);
    return () => { window.removeEventListener("online", onOnline); window.clearInterval(timer); };
  }, [data.receipts.length]);

  if (!items.length) return null;

  const label = (item: QueuedReceipt): string =>
    item.status === "done" ? t("Citit")
    : item.status === "reading" ? t("Se citește…")
    : item.status === "failed" ? t("Eșuat — reîncearcă")
    : t("În așteptare");

  return (
    <div className="bf-scan-queue" role="status" aria-label={t("Bonuri în coadă")}>
      <p className="bf-scan-queue-title">{t("Bonuri în coadă: se citesc singure când revine cota sau internetul. Poza rămâne doar pe telefon, până le citești sau le ștergi.")}</p>
      <ul>
        {items.map((item) => (
          <li key={item.id} className={`is-${item.status}`}>
            {item.status === "done" ? <CheckCircle2 size={16} aria-hidden="true" />
              : item.status === "reading" ? <Loader2 size={16} className="bf-spin" aria-hidden="true" />
              : item.status === "failed" ? <TriangleAlert size={16} aria-hidden="true" />
              : <Clock3 size={16} aria-hidden="true" />}
            <span>{label(item)}{item.result?.store ? ` · ${item.result.store}` : ""}</span>
            {item.status === "done" && item.result && <button type="button" className="bf-link-button" onClick={() => { const result = item.result!; removeQueuedReceipt(item.id); onOpen(result); }}>{t("Deschide bonul")}</button>}
            {item.status === "failed" && <button type="button" className="bf-link-button" onClick={() => { retryQueuedReceipt(item.id); void processReceiptQueue({ scan: (images, categories, context) => requestReceiptScan(images, categories, context) }); }}><RotateCcw size={14} aria-hidden="true" /> {t("Reîncearcă")}</button>}
            <button type="button" className="bf-link-button" aria-label={t("Șterge bonul din coadă")} onClick={() => removeQueuedReceipt(item.id)}><Trash2 size={14} aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}
