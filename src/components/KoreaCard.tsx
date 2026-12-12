"use client";
/**
 * "Compare with Korea": today's cheapest near you, the German average and the
 * Korean national average on one € scale (bars start at zero so lengths are
 * honest), with the Korean price also in won.
 */
import { useT, type MessageKey } from "@/i18n";
import { formatCt, formatEuro, formatLitrePrice, formatMonthDay } from "@/lib/format";
import { compareKorea, formatKrw, koreaSeries, type KoreaData } from "@/lib/korea";
import { KoreaTrend } from "./KoreaTrend";
import type { Fuel } from "@/lib/types";

interface KoreaCardProps {
  data: KoreaData;
  fuel: Fuel;
  /** Cheapest open station near the user (€/L). */
  today: number | null;
  /** Latest German national average for the matching fuel (€/L). */
  national: number | null;
  litres: number;
  className?: string;
}

export function KoreaCard({ data, fuel, today, national, litres, className = "" }: KoreaCardProps) {
  const { t, lang } = useT();
  const c = compareKorea(data, fuel, today, national);
  const fuelName = t(c.fuel === "diesel" ? "kr.diesel" : "kr.gasoline");
  const ref = c.diffToToday ?? c.diffToNational;
  const refKey = c.diffToToday !== null ? "today" : "national";

  const rows = [
    ...(today !== null ? [{ key: "today", label: t("kr.rowToday"), eur: today, bar: "bg-accent", strong: true }] : []),
    ...(national !== null ? [{ key: "national", label: t("kr.rowNational"), eur: national, bar: "bg-ink-3/60", strong: false }] : []),
    { key: "korea", label: t("kr.rowKorea"), eur: c.eur, bar: "bg-ink", strong: true, krw: c.krw },
  ];
  const max = Math.max(...rows.map((r) => r.eur));
  const series = koreaSeries(data, c.fuel);

  return (
    <section aria-labelledby="cmp-korea" className={`mt-4 rounded-[var(--radius-card)] bg-surface px-4 pt-4 pb-4 ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id="cmp-korea" className="text-title font-bold">
            {t("kr.title", { fuel: fuelName })}
          </h2>
          <p className="mt-0.5 text-meta text-ink-2">{t("kr.sub", { date: formatMonthDay(data.date, lang) })}</p>
        </div>
        {data.sample && <span className="shrink-0 rounded-md bg-warn-soft px-1.5 py-0.5 text-xs font-bold text-warn-ink">{t("local.sample")}</span>}
      </div>

      <p className="mt-3 text-ui leading-relaxed">
        <strong className="font-semibold">
          {t("kr.headline", { fuel: fuelName, krw: formatKrw(c.krw, lang), eur: formatLitrePrice(c.eur) })}
        </strong>
        {ref !== null && Math.abs(ref) >= 0.005 && (
          <span className="block text-ink-2">
            {t((ref < 0 ? `kr.cheaper.${refKey}` : `kr.pricier.${refKey}`) as MessageKey, {
              ct: formatCt(Math.abs(ref)),
              litres,
              euro: formatEuro(Math.abs(ref) * litres),
            })}
          </span>
        )}
      </p>

      <ul className="mt-3 space-y-2.5" aria-label={t("kr.barsAria")}>
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[minmax(6.5rem,auto)_1fr_auto] items-center gap-2.5">
            <span className={`text-sm ${r.strong ? "font-semibold" : "text-ink-2"}`}>{r.label}</span>
            <span className="h-3 w-full min-w-8" aria-hidden="true">
              <span className={`block h-full rounded-r-[4px] ${r.bar}`} style={{ width: `${Math.max(4, (r.eur / max) * 100)}%` }} />
            </span>
            <span className="tnum text-right text-sm whitespace-nowrap">
              <span className={r.strong ? "font-bold" : ""}>{formatLitrePrice(r.eur)}</span>
              {"krw" in r && r.krw !== undefined && <span className="block text-xs text-ink-2">{formatKrw(r.krw, lang)}</span>}
            </span>
          </li>
        ))}
      </ul>

      {series.length >= 7 && <KoreaTrend points={series} fuelName={fuelName} />}

      <p className="mt-3 text-xs leading-relaxed text-ink-3">
        {c.weekChangeKrw !== null && c.weekChangeKrw !== 0 && (
          <span className="block">
            {t(c.weekChangeKrw < 0 ? "kr.weekDown" : "kr.weekUp", { krw: formatKrw(Math.abs(c.weekChangeKrw), lang) })}
          </span>
        )}
        <span className="whitespace-nowrap">{t("kr.fx", { rate: formatKrw(c.krwPerEur, lang), date: formatMonthDay(data.fx.date, lang) })}</span>
      </p>
      <p className="mt-1 text-xs leading-relaxed text-ink-3">{t(c.fuel === "diesel" ? "kr.noteDiesel" : "kr.noteGasoline")}</p>
      {data.sample && <p className="mt-1 text-xs leading-relaxed text-ink-3">{t("kr.sampleNote")}</p>}
    </section>
  );
}
