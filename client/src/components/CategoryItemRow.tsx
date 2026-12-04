/**
 * Un produs din lista unei categorii (Statistici, Rapoarte). Atins, arată bonurile din care vine:
 * ziua, magazinul și cât a costat acolo, ca omul să vadă de unde iese suma.
 */
import { ChevronDown, ChevronUp } from "lucide-react";
import type { ItemSeen } from "@/lib/shop-stats";
import { receiptVendorName } from "@/lib/price-history";
import { dateFormat, t } from "@/lib/i18n";

const SEEN_LIMIT = 12;
const lei = (value: number) => `${value.toLocaleString("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\u00a0lei`;

export type CategoryItemView = { label: string; amount: number; count: number; seen?: ItemSeen[] };

export function CategoryItemRow({ item, open, onToggle }: { item: CategoryItemView; open: boolean; onToggle: () => void }) {
  const name = item.label === "Rând fără nume" ? t(item.label) : item.label;
  const body = <>
    <span>{name}{item.count > 1 && <small> · {t("{count} ori", { count: item.count })}</small>}</span>
    <b>{lei(item.amount)}</b>
  </>;
  if (!item.seen?.length) return <li className="bn-item-row">{body}</li>;
  return <li className={`bn-item-row${open ? " is-open" : ""}`}>
    <button type="button" className="bn-item-btn" aria-expanded={open} aria-label={t("Vezi bonurile cu {item}", { item: name })} onClick={onToggle}>
      {body}{open ? <ChevronUp size={14} aria-hidden="true" className="bn-item-chev" /> : <ChevronDown size={14} aria-hidden="true" className="bn-item-chev" />}
    </button>
    {open && <ul className="bn-item-seen" aria-label={t("Bonurile cu {item}", { item: name })}>
      {item.seen.slice(0, SEEN_LIMIT).map((seen, index) => <li key={`${seen.id}-${index}`}>
        <span>{dateFormat(seen.date, { day: "numeric", month: "short", year: "numeric" })} · {receiptVendorName(seen.vendor) || t("Magazin necunoscut")}</span>
        <b>{lei(seen.amount)}</b>
      </li>)}
      {item.seen.length > SEEN_LIMIT && <li className="bn-item-seen-more">{t("și încă {count}", { count: item.seen.length - SEEN_LIMIT })}</li>}
    </ul>}
  </li>;
}
