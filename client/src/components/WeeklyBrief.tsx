import { useMemo } from "react";
import { Newspaper } from "lucide-react";
import { isoToday, type AppData } from "@/lib/finance-data";
import { buildWeeklyBrief } from "@/lib/weekly-brief";
import { t } from "@/lib/i18n";

/**
 * Ecranul brief-ului săptămânal „Unde s-au dus banii": săptămâna încheiată,
 * pe scurt și cu cifre — același conținut ca notificarea de duminică seara,
 * calculat pe loc, determinist, fără AI.
 */
export function WeeklyBrief({ data }: { data: AppData }) {
  const brief = useMemo(() => buildWeeklyBrief(data, isoToday()), [data]);
  if (brief.total <= 0) return null;
  return (
    <section className="sh-card bf-weekly-brief" aria-label={t("Brief-ul săptămânal")}>
      <p className="sh-kicker"><Newspaper size={14} aria-hidden="true" /> {t("Brief-ul săptămânal")}</p>
      <h3>{t("Unde s-au dus banii săptămâna trecută")}</h3>
      <p className="bf-weekly-brief-range">{brief.from.split("-").reverse().join(".")} — {brief.to.split("-").reverse().join(".")}</p>
      <ul className="bf-weekly-brief-lines">
        {brief.lines.map((line, index) => <li key={index}>{line}</li>)}
      </ul>
      <p className="sh-muted">{t("Îl primești și ca notificare, duminică la 19:00. Îl poți opri din Setări → Notificări.")}</p>
    </section>
  );
}
