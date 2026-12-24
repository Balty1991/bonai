/**
 * Brief-ul săptămânal „Unde s-au dus banii" (Lot 4b): determinist, calculat pe
 * telefon din datele existente — raportul săptămânii trecute față de cea
 * dinainte, categoria/magazinul/produsul de top și observațiile de obiceiuri.
 * Fără AI, fără server: aceleași cifre peste tot (ecran și notificare).
 */
import type { AppData } from "./finance-data";
import { buildReport } from "./reports";
import { habitInsights, type Insight } from "./habit-insights";
import { addIsoDays, isoToday } from "./finance-data";
import { t } from "./i18n";

export type WeeklyBrief = {
  from: string;
  to: string;
  /** Total cumpărături + plăți fixe, săptămâna încheiată. */
  total: number;
  shoppingTotal: number;
  previousTotal: number;
  /** Variația față de săptămâna dinainte, în procente; undefined fără termen de comparație. */
  changePct?: number;
  topCategory?: { label: string; amount: number };
  topStore?: { label: string; amount: number };
  topProduct?: { label: string; amount: number };
  insights: Insight[];
  lines: string[];
};

const r2 = (value: number) => Math.round(value * 100) / 100;
const lei = (value: number) => `${r2(value).toLocaleString("ro-RO", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}\u00a0lei`;

/** Brief-ul săptămânii încheiate (luni–duminică) dinaintea lui `today`. */
export function buildWeeklyBrief(data: AppData, today = isoToday()): WeeklyBrief {
  // Săptămâna curentă din raport e cea în curs; brief-ul vorbește despre cea încheiată: ancora = acum 7 zile.
  const anchor = addIsoDays(today, -7);
  const report = buildReport(data, "week", anchor);
  const previous = buildReport(data, "week", anchor, -1);
  const topCategory = report.categories[0] ? { label: report.categories[0].label, amount: report.categories[0].amount } : undefined;
  const topStore = report.stores[0] ? { label: report.stores[0].label, amount: report.stores[0].amount } : undefined;
  const topProduct = report.products[0] ? { label: report.products[0].label, amount: report.products[0].amount } : undefined;
  const changePct = previous.total > 0 ? Math.round(((report.total - previous.total) / previous.total) * 100) : undefined;
  const insights = habitInsights(data, today).slice(0, 3);
  const lines = [
    t("Unde s-au dus banii: {amount} săptămâna trecută", { amount: lei(report.total) }),
    ...(changePct !== undefined ? [changePct === 0 ? t("La fel ca săptămâna dinainte.") : changePct > 0 ? t("Cu {percent}% mai mult decât săptămâna dinainte.", { percent: changePct }) : t("Cu {percent}% mai puțin decât săptămâna dinainte.", { percent: Math.abs(changePct) })] : []),
    ...(topCategory ? [t("Cei mai mulți bani: {category} — {amount}.", { category: topCategory.label, amount: lei(topCategory.amount) })] : []),
    ...(topStore ? [t("Magazinul săptămânii: {store} — {amount}.", { store: topStore.label, amount: lei(topStore.amount) })] : []),
    ...(topProduct ? [t("Produsul de top: {product} — {amount}.", { product: topProduct.label, amount: lei(topProduct.amount) })] : []),
    ...insights.map((insight) => `${insight.title}. ${insight.body}`),
  ];
  return { from: report.from, to: report.to, total: r2(report.total), shoppingTotal: r2(report.shopping.total), previousTotal: r2(previous.total), changePct, topCategory, topStore, topProduct, insights, lines };
}

/** Corpul scurt al notificării de duminică: prima linie + comparația, fără sume când aplicația e blocată cu PIN (o face apelantul). */
export function weeklyBriefNotification(brief: WeeklyBrief): { title: string; body: string } {
  return {
    title: t("Unde s-au dus banii săptămâna asta"),
    body: brief.lines.slice(0, 2).join(" "),
  };
}
