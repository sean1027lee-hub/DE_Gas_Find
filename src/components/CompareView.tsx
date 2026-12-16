"use client";
/**
 * "비교" tab: puts today's prices in context with EU Weekly Oil Bulletin data —
 * Germany vs. its own history, vs. neighbouring countries, and the tax share.
 */
import { useMemo, useState, type ReactNode } from "react";
import { useT, type MessageKey } from "@/i18n";
import {
  NEIGHBOURS,
  benchmarkFuel,
  germanyRank,
  rankCountries,
  seriesOf,
  taxShare,
  verdictFor,
  windowOf,
  windowStats,
  yearlySummary,
  type Benchmarks,
  type RankedCountry,
} from "@/lib/benchmarks";
import { formatCt, formatCtDiff, formatEuro, formatLitrePrice, formatMonthDay } from "@/lib/format";
import { localStats, localWindow, type LocalPoint } from "@/lib/localHistory";
import { FUEL_LABELS, FUELS, type Fuel } from "@/lib/types";
import type { KoreaData } from "@/lib/korea";
import { KoreaCard } from "./KoreaCard";
import type { LocalModel } from "./local-model";
import { PriceRangeBar, type RangeMarker } from "./PriceRangeBar";
import { Segmented } from "./Segmented";
import { StatusMessage } from "./StatusMessage";
import { TierBadge } from "./Tier";
import { TrendChart, type ChartPoint } from "./TrendChart";

interface CompareViewProps {
  data: Benchmarks | null;
  fuel: Fuel;
  onFuelChange: (fuel: Fuel) => void;
  litres: number;
  /** Local history or today's live spread for `fuel`; null before the first result. */
  local: LocalModel | null;
  /** Korea comparison data (Opinet + ECB), null when not available. */
  korea: KoreaData | null;
}

type Range = 1 | 3 | 10;
type Scope = "local" | "national";

function Card({ title, sub, children, id }: { title: string; sub?: ReactNode; children: ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="surface-panel mt-4 rounded-[var(--radius-card)] bg-surface px-4 pt-4 pb-4">
      <h2 id={id} className="text-title font-bold">
        {title}
      </h2>
      {sub && <p className="mt-0.5 text-meta text-ink-2">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Stat({ label, value, note, emphasis }: { label: string; value: string; note?: string; emphasis?: boolean }) {
  return (
    <div className={`rounded-[10px] px-3 py-2.5 ${emphasis ? "bg-accent-soft" : "bg-surface-2"}`}>
      <dt className={`text-xs font-medium ${emphasis ? "text-accent-soft-ink" : "text-ink-2"}`}>{label}</dt>
      <dd className="mt-0.5 text-title font-bold">{value}</dd>
      {note && <dd className="tnum text-xs text-ink-3">{note}</dd>}
    </div>
  );
}

function Legend({ items }: { items: { swatch: "line" | "band" | "ref" | "avg" | "today"; label: string }[] }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-2" aria-hidden="true">
      {items.map((it) => (
        <span key={it.label} className="flex items-center gap-1.5">
          {it.swatch === "line" && <span className="h-0.5 w-4 rounded-full bg-accent" />}
          {it.swatch === "band" && <span className="h-2.5 w-4 rounded-[3px] bg-[var(--band)]" />}
          {it.swatch === "ref" && <span className="h-0.5 w-4 rounded-full bg-ink-3" />}
          {it.swatch === "avg" && <span className="w-4 border-t-[1.5px] border-dashed border-ink-2" />}
          {it.swatch === "today" && <span className="size-2 rotate-45 bg-ink" />}
          {it.label}
        </span>
      ))}
    </div>
  );
}

const signedEuro = (v: number) => `${v >= 0 ? "+" : "−"}${formatEuro(Math.abs(v))}`;
const short = (v: number) => formatLitrePrice(v).replace(" €", "");

/** Calendar-year averages of the local series (newest first). */
function localYears(points: LocalPoint[]) {
  const by = new Map<number, LocalPoint[]>();
  for (const p of points) {
    const y = Number(p.date.slice(0, 4));
    (by.get(y) ?? by.set(y, []).get(y)!).push(p);
  }
  const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  return [...by.entries()]
    .map(([year, pts]) => ({
      year,
      weeks: pts.length,
      median: avg(pts.map((p) => p.median)),
      low: avg(pts.map((p) => p.low)),
      high: avg(pts.map((p) => p.high)),
    }))
    .sort((a, b) => b.year - a.year);
}

export function CompareView({ data, fuel, onFuelChange, litres, local, korea }: CompareViewProps) {
  const { t, lang } = useT();
  const [range, setRange] = useState<Range>(3);
  const [scopePref, setScope] = useState<Scope>("local");
  const [allCountries, setAllCountries] = useState(false);
  const country = (code: string) => t(`country.${code}` as MessageKey);
  const day = (iso: string) => formatMonthDay(iso, lang);
  const bFuel = benchmarkFuel(fuel);
  const hasHistory = local?.kind === "history";
  const scope: Scope = hasHistory ? scopePref : "national";

  const series = useMemo(() => (data ? seriesOf(data, bFuel) : []), [data, bFuel]);
  const three = useMemo(() => windowStats(series, 3), [series]);
  const localRange: Range = range === 10 ? 3 : range;
  const effRange: Range = scope === "local" ? localRange : range;
  const ranged = useMemo(() => windowStats(series, effRange), [series, effRange]);
  const rangePoints = useMemo(() => windowOf(series, effRange), [series, effRange]);
  const years = useMemo(() => yearlySummary(series), [series]);
  const localWin = useMemo(() => (hasHistory ? localWindow(local!.points, localRange) : []), [hasHistory, local, localRange]);
  const localRanged = useMemo(() => (hasHistory ? localStats(local!.points, localRange) : null), [hasHistory, local, localRange]);
  const lYears = useMemo(() => (hasHistory ? localYears(localWindow(local!.points, 3)) : []), [hasHistory, local]);

  if (!data) return <div className="skeleton mx-4 h-64" aria-label={t("cmp.loading")} />;
  if (!three || !ranged) return <StatusMessage title={t("cmp.noData")} description={t("error.later")} />;

  const fuelName = FUEL_LABELS[fuel];
  const natFuelName = t(bFuel === "diesel" ? "fuelGroup.diesel" : "fuelGroup.petrolLong");
  const verdict = verdictFor(three.percentile);
  const diff3y = three.latest.price - three.average;
  const yoy = three.yearAgo ? three.latest.price - three.yearAgo.price : null;
  const neighbours = rankCountries(data, bFuel, NEIGHBOURS);
  const everyone = rankCountries(data, bFuel);
  const rank = germanyRank(data, bFuel);
  const tax = taxShare(data, bFuel);
  const cheapestNeighbour = neighbours.find((c) => !c.isGermany && !c.isAggregate && c.diffToGermany < 0);
  const de = everyone.find((c) => c.isGermany)!;
  const countries = allCountries ? everyone : neighbours;
  const maxPrice = Math.max(...countries.map((c) => c.price));
  const percentileText =
    verdict === "high"
      ? t("cmp.pctHigh", { n: Math.max(1, 100 - three.percentile) })
      : verdict === "low"
        ? t("cmp.pctLow", { n: Math.max(1, three.percentile) })
        : t("cmp.pctMid", { n: three.percentile });
  const [euros, decimals] = three.latest.price.toFixed(3).split(".");
  const today = local?.today ?? null;
  const ls = local?.stats ?? null;

  return (
    <div className="px-4 pb-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-4 lg:[&>*]:min-w-0">
      <div className="space-y-2 lg:col-span-2">
        <Segmented<Fuel>
          label={t("cmp.fuelLabel")}
          value={fuel}
          onChange={onFuelChange}
          options={FUELS.map((f) => ({ value: f, label: FUEL_LABELS[f].replace("Super ", "") }))}
        />
        {hasHistory && (
          <Segmented<Scope>
            label={t("cmp.scopeLabel")}
            size="sm"
            value={scope}
            onChange={setScope}
            options={[
              { value: "local", label: t("cmp.scopeLocal") },
              { value: "national", label: t("cmp.scopeNational") },
            ]}
          />
        )}
      </div>

      {scope === "local" && ls && local ? (
        <>
          {/* Headline: what this area usually pays */}
          <section
            aria-labelledby="cmp-now"
            className="mt-4 rounded-[var(--radius-card)] bg-board px-4 pt-3.5 pb-4 text-board-ink ring-1 ring-board-line lg:col-span-2"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 id="cmp-now" className="text-meta text-board-ink-2">
                {t("cmp.localNowLabel", { fuel: fuelName })}
                <span className="block text-xs">{t("cmp.localArea", { area: local.area ?? "", n: local.stations })}</span>
              </h2>
              {local.sample && (
                <span className="shrink-0 rounded-md bg-warn-soft px-1.5 py-0.5 text-xs font-bold text-warn-ink">{t("local.sample")}</span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
              <span className="num text-display-md leading-[1.05] font-extrabold tracking-[-0.04em]">
                {ls.median.toFixed(3).split(".")[0]}
                <span className="price-comma">,</span>
                {ls.median.toFixed(3).split(".")[1]}
                <span className="ml-1.5 font-sans text-lg font-semibold tracking-normal text-board-ink-2">€/L</span>
              </span>
              {local.verdict && (
                <TierBadge tier={local.verdict} className="mb-2 px-2 py-1 text-sm">
                  {t("cmp.todayVerdict", { verdict: t(`verdict.${local.verdict}`) })}
                </TierBadge>
              )}
            </div>
            <p className="mt-0.5 text-xs text-board-ink-2">{t("cmp.localMedianNote")}</p>
            <dl className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-[10px] bg-board-line">
              {[
                { k: "cmp.colLow" as const, v: ls.low },
                { k: "cmp.colHigh" as const, v: ls.high },
                ...(ls.evening !== null ? [{ k: "cmp.colEvening" as const, v: ls.evening }] : []),
              ].map(({ k, v }) => (
                <div key={k} className="bg-board px-2.5 py-2">
                  <dt className="text-xs text-board-ink-2">{t(k)}</dt>
                  <dd className="tnum text-ui font-bold">{formatLitrePrice(v)}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3">
              <PriceRangeBar
                tone="board"
                low={ls.low}
                high={ls.high}
                markers={[
                  { value: ls.median, label: t("local.bar.median", { price: short(ls.median) }), kind: "median" },
                  ...(today !== null
                    ? [{ value: today, label: t("local.bar.today", { price: short(today) }), kind: "today", tier: local.verdict ?? undefined } as RangeMarker]
                    : []),
                  ...(local.national
                    ? [{ value: local.national.price, label: t("local.bar.national", { price: short(local.national.price) }), kind: "national" } as RangeMarker]
                    : []),
                ]}
                ariaLabel={t("local.bar.aria", {
                  fuel: fuelName,
                  low: formatLitrePrice(ls.low),
                  high: formatLitrePrice(ls.high),
                  median: formatLitrePrice(ls.median),
                  today: today !== null ? formatLitrePrice(today) : "–",
                })}
              />
            </div>
            {today !== null && local.diffToUsualLow !== null && local.percentile !== null && (
              <p className="mt-2 text-ui leading-relaxed">
                <strong className="font-semibold">
                  {Math.abs(local.diffToUsualLow) < 0.005
                    ? t("local.todaySame")
                    : t(local.diffToUsualLow < 0 ? "local.todayCheaper" : "local.todayPricier", { ct: formatCt(Math.abs(local.diffToUsualLow)) })}
                </strong>
                <span className="block text-meta text-board-ink-2">
                  {local.verdict === "high"
                    ? t("cmp.localPctHigh", { n: Math.max(1, 100 - local.percentile) })
                    : t("cmp.localPctLow", { n: Math.max(1, local.percentile) })}
                </span>
              </p>
            )}
            {local.sample && <p className="mt-2 text-xs leading-relaxed text-board-ink-2">{t("cmp.sampleNote")}</p>}
          </section>

          {/* One fill-up: today / usual here / national */}
          <Card id="cmp-fill" title={t("cmp.fillTitle", { litres })} sub={t("cmp.fillSubLocal")}>
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(5.25rem,1fr))] gap-2">
              {today !== null && <Stat emphasis label={t("cmp.fillToday")} value={formatEuro(today * litres)} />}
              <Stat
                label={t("cmp.fillUsual")}
                value={formatEuro(ls.median * litres)}
                note={today !== null ? t("cmp.nowDiff", { diff: signedEuro((today - ls.median) * litres) }) : undefined}
              />
              {local.national && (
                <Stat
                  label={t("cmp.fillNational")}
                  value={formatEuro(local.national.price * litres)}
                  note={today !== null ? t("cmp.nowDiff", { diff: signedEuro((today - local.national.price) * litres) }) : undefined}
                />
              )}
            </dl>
          </Card>

          {/* Local trend with range band */}
          {localRanged && localWin.length > 1 && (
            <Card id="cmp-trend" title={t("cmp.trendTitleLocal")} sub={t("cmp.trendSubLocal")}>
              <Segmented<Range>
                label={t("cmp.range")}
                size="sm"
                value={localRange}
                onChange={setRange}
                options={([1, 3] as Range[]).map((n) => ({ value: n, label: t("cmp.years", { n }) }))}
              />
              <Legend
                items={[
                  { swatch: "line", label: t("cmp.legendMedian") },
                  { swatch: "band", label: t("cmp.legendBand") },
                  { swatch: "ref", label: t("cmp.legendNational") },
                  { swatch: "avg", label: t("cmp.legendAvg", { n: localRange, price: formatLitrePrice(localRanged.median) }) },
                  ...(today !== null ? [{ swatch: "today" as const, label: t("cmp.legendToday") }] : []),
                ]}
              />
              <div className="-mx-1 mt-1">
                <TrendChart
                  points={localWin.map((p): ChartPoint => ({ date: p.date, price: p.median, low: p.low, high: p.high, evening: p.evening }))}
                  average={localRanged.median}
                  reference={local.nationalSeries}
                  today={today !== null ? { price: today, label: t("chart.today", { price: short(today) }) } : null}
                  names={{ main: t("cmp.legendMedian"), band: t("chart.band"), reference: t("cmp.legendNational"), evening: t("chart.evening") }}
                  label={t("cmp.chartAriaLocal", {
                    n: localRange,
                    fuel: fuelName,
                    avg: formatLitrePrice(localRanged.median),
                    low: formatLitrePrice(localRanged.low),
                    high: formatLitrePrice(localRanged.high),
                    now: formatLitrePrice(localRanged.latest.median),
                  })}
                />
              </div>
              <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(5.25rem,1fr))] gap-2">
                <Stat label={t("cmp.statMedian", { n: localRange })} value={formatLitrePrice(localRanged.median)} />
                <Stat label={t("cmp.lowestCheap")} value={formatLitrePrice(localRanged.minLow.low)} note={localRanged.minLow.date.replaceAll("-", ".")} />
                <Stat label={t("cmp.highestPricey")} value={formatLitrePrice(localRanged.maxHigh.high)} note={localRanged.maxHigh.date.replaceAll("-", ".")} />
              </dl>
              <details className="group mt-3">
                <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-semibold text-accent">{t("cmp.yearTable")}</summary>
                <table className="tnum mt-1 w-full text-sm">
                  <caption className="sr-only">{t("cmp.yearCaptionLocal")}</caption>
                  <thead>
                    <tr className="text-left text-xs text-ink-2">
                      <th scope="col" className="py-1.5 font-medium">{t("cmp.colYear")}</th>
                      <th scope="col" className="py-1.5 text-right font-medium">{t("cmp.colMedian")}</th>
                      <th scope="col" className="py-1.5 text-right font-medium">{t("cmp.colLow")}</th>
                      <th scope="col" className="py-1.5 text-right font-medium">{t("cmp.colHigh")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {lYears.map((y) => (
                      <tr key={y.year}>
                        <th scope="row" className="py-1.5 text-left font-medium">
                          {y.year}
                          {y.weeks < 50 && <span className="ml-1 text-xs font-normal text-ink-3">{t("cmp.weeks", { n: y.weeks })}</span>}
                        </th>
                        <td className="py-1.5 text-right">{formatLitrePrice(y.median)}</td>
                        <td className="py-1.5 text-right text-ink-2">{formatLitrePrice(y.low)}</td>
                        <td className="py-1.5 text-right text-ink-2">{formatLitrePrice(y.high)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </Card>
          )}
        </>
      ) : (
        <>
          {local?.kind === "today" && local.spread && today !== null ? (
            <>
              {/* Headline without history: today's cheapest around the user, national as context */}
              <section
                aria-labelledby="cmp-now"
                className="mt-4 rounded-[var(--radius-card)] bg-board px-4 pt-3.5 pb-4 text-board-ink ring-1 ring-board-line lg:col-span-2"
              >
                <h2 id="cmp-now" className="text-meta text-board-ink-2">
                  {t("cmp.todayNowLabel", { fuel: fuelName, n: local.spread.count })}
                </h2>
                <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
                  <span className="num text-display-md leading-[1.05] font-extrabold tracking-[-0.04em]">
                    {today.toFixed(3).split(".")[0]}
                    <span className="price-comma">,</span>
                    {today.toFixed(3).split(".")[1]}
                    <span className="ml-1.5 font-sans text-lg font-semibold tracking-normal text-board-ink-2">€/L</span>
                  </span>
                </div>
                <p className="mt-0.5 text-meta text-board-ink-2">
                  {t("cmp.todayRange", { low: formatLitrePrice(local.spread.min), high: formatLitrePrice(local.spread.max) })}
                </p>
                <div className="mt-3">
                  <PriceRangeBar
                    tone="board"
                    low={local.spread.min}
                    high={local.spread.max}
                    markers={[
                      { value: local.spread.median, label: t("local.bar.middle", { price: short(local.spread.median) }), kind: "median" },
                      { value: today, label: t("local.bar.today", { price: short(today) }), kind: "today" },
                      { value: three.latest.price, label: t("local.bar.national", { price: short(three.latest.price) }), kind: "national" },
                    ]}
                    ariaLabel={t("local.bar.ariaToday", {
                      fuel: fuelName,
                      low: formatLitrePrice(local.spread.min),
                      high: formatLitrePrice(local.spread.max),
                      median: formatLitrePrice(local.spread.median),
                    })}
                  />
                </div>
                <p className="mt-2 text-ui leading-relaxed">
                  <strong className="font-semibold">
                    {t(today <= three.latest.price ? "cmp.todayVsNationalLower" : "cmp.todayVsNationalHigher", {
                      ct: formatCt(Math.abs(today - three.latest.price)),
                    })}
                  </strong>
                </p>
                <p className="mt-1 text-xs leading-relaxed text-board-ink-2">{t("local.whyHigher")}</p>
              </section>

              {/* National average as context */}
              <Card id="cmp-national" title={t("cmp.nationalTitle", { fuel: natFuelName })} sub={t("cmp.nationalSub", { date: day(three.latest.date) })}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-display-sm font-extrabold tracking-[-0.03em]">{formatLitrePrice(three.latest.price)}</span>
                  <TierBadge tier={verdict} className="px-2 py-1 text-sm">
                    {t("local.verdict", { verdict: t(`verdict.${verdict}`) })}
                  </TierBadge>
                </div>
                <p className="mt-2 text-ui leading-relaxed">
                  {t(diff3y >= 0 ? "cmp.higher" : "cmp.lower", { avg: formatLitrePrice(three.average), ct: formatCt(Math.abs(diff3y)) })}
                </p>
                <p className="mt-0.5 text-meta text-ink-2">{percentileText}</p>
                {fuel === "e10" && <p className="mt-2 text-xs leading-relaxed text-ink-2">{t("cmp.e10Note")}</p>}
              </Card>
            </>
          ) : (
          // Headline: this week vs. the last three years (national)
          <section
            aria-labelledby="cmp-now"
            className="mt-4 rounded-[var(--radius-card)] bg-board px-4 pt-3.5 pb-4 text-board-ink ring-1 ring-board-line lg:col-span-2"
          >
            <h2 id="cmp-now" className="text-meta text-board-ink-2">
              {t("cmp.nowLabel", { fuel: natFuelName, date: day(three.latest.date) })}
            </h2>
            <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
              <span className="num text-display-md leading-[1.05] font-extrabold tracking-[-0.04em]">
                {euros}
                <span className="price-comma">,</span>
                {decimals}
                <span className="ml-1.5 font-sans text-lg font-semibold tracking-normal text-board-ink-2">€/L</span>
              </span>
              <TierBadge tier={verdict} className="mb-2 px-2 py-1 text-sm">
                {t(`verdict.${verdict}`)}
              </TierBadge>
            </div>
            <p className="mt-2 text-ui leading-relaxed">
              <strong className="font-semibold">
                {t(diff3y >= 0 ? "cmp.higher" : "cmp.lower", { avg: formatLitrePrice(three.average), ct: formatCt(Math.abs(diff3y)) })}
              </strong>
            </p>
            <p className="mt-0.5 text-meta text-board-ink-2">{percentileText}</p>
            {fuel === "e10" && <p className="mt-2 text-xs leading-relaxed text-board-ink-2">{t("cmp.e10Note")}</p>}
          </section>
          )}

          {/* What it means for one fill-up */}
          <Card id="cmp-fill" title={t("cmp.fillTitle", { litres })} sub={t("cmp.fillSub")}>
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(5.25rem,1fr))] gap-2">
              <Stat label={t("cmp.thisWeek")} value={formatEuro(three.latest.price * litres)} />
              <Stat
                label={t("cmp.yearAgo")}
                value={three.yearAgo ? formatEuro(three.yearAgo.price * litres) : "–"}
                note={yoy !== null ? t("cmp.nowDiff", { diff: signedEuro(yoy * litres) }) : undefined}
              />
              <Stat
                label={t("cmp.avg3y")}
                value={formatEuro(three.average * litres)}
                note={t("cmp.nowDiff", { diff: signedEuro(diff3y * litres) })}
              />
            </dl>
          </Card>

          {/* Trend */}
          <Card id="cmp-trend" title={t("cmp.trendTitle")} sub={t("cmp.trendSub")}>
            <Segmented<Range>
              label={t("cmp.range")}
              size="sm"
              value={range}
              onChange={setRange}
              options={([1, 3, 10] as Range[]).map((n) => ({ value: n, label: t("cmp.years", { n }) }))}
            />
            <Legend
              items={[
                { swatch: "line", label: t("cmp.legendWeekly") },
                { swatch: "avg", label: t("cmp.legendAvg", { n: range, price: formatLitrePrice(ranged.average) }) },
                ...(today !== null ? [{ swatch: "today" as const, label: t("cmp.legendToday") }] : []),
              ]}
            />
            <div className="-mx-1 mt-1">
              <TrendChart
                points={rangePoints}
                average={ranged.average}
                today={today !== null ? { price: today, label: t("chart.today", { price: short(today) }) } : null}
                names={{ main: t("cmp.legendWeekly") }}
                label={t("cmp.chartAria", {
                  n: range,
                  fuel: natFuelName,
                  avg: formatLitrePrice(ranged.average),
                  min: formatLitrePrice(ranged.min.price),
                  max: formatLitrePrice(ranged.max.price),
                  now: formatLitrePrice(ranged.latest.price),
                })}
              />
            </div>
            <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(5.25rem,1fr))] gap-2">
              <Stat label={t("cmp.statAvg", { n: range })} value={formatLitrePrice(ranged.average)} />
              <Stat label={t("cmp.min")} value={formatLitrePrice(ranged.min.price)} note={ranged.min.date.replaceAll("-", ".")} />
              <Stat label={t("cmp.max")} value={formatLitrePrice(ranged.max.price)} note={ranged.max.date.replaceAll("-", ".")} />
            </dl>
            <details className="group mt-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-semibold text-accent">{t("cmp.yearTable")}</summary>
              <table className="tnum mt-1 w-full text-sm">
                <caption className="sr-only">{t("cmp.yearCaption")}</caption>
                <thead>
                  <tr className="text-left text-xs text-ink-2">
                    <th scope="col" className="py-1.5 font-medium">{t("cmp.colYear")}</th>
                    <th scope="col" className="py-1.5 text-right font-medium">{t("cmp.colAvg")}</th>
                    <th scope="col" className="py-1.5 text-right font-medium">{t("cmp.min")}</th>
                    <th scope="col" className="py-1.5 text-right font-medium">{t("cmp.max")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {years.map((y) => (
                    <tr key={y.year}>
                      <th scope="row" className="py-1.5 text-left font-medium">
                        {y.year}
                        {y.weeks < 50 && <span className="ml-1 text-xs font-normal text-ink-3">{t("cmp.weeks", { n: y.weeks })}</span>}
                      </th>
                      <td className="py-1.5 text-right">{formatLitrePrice(y.average)}</td>
                      <td className="py-1.5 text-right text-ink-2">{formatLitrePrice(y.min)}</td>
                      <td className="py-1.5 text-right text-ink-2">{formatLitrePrice(y.max)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </Card>
        </>
      )}

      {/* South Korea */}
      {korea && <KoreaCard data={korea} fuel={fuel} today={today} national={three.latest.price} litres={litres} />}

      {/* Countries */}
      <Card
        id="cmp-countries"
        title={t(allCountries ? "cmp.eu" : "cmp.neighbours")}
        sub={rank ? t("cmp.rank", { of: rank.of, n: rank.of - rank.rank + 1, date: day(data.latestDate) }) : undefined}
      >
        {cheapestNeighbour && !allCountries && (
          <p className="mb-3 rounded-[10px] bg-surface-2 px-3 py-2.5 text-sm leading-relaxed">
            {t("cmp.border", {
              country: country(cheapestNeighbour.code),
              ct: formatCt(-cheapestNeighbour.diffToGermany),
              litres,
              euro: formatEuro(-cheapestNeighbour.diffToGermany * litres),
            })}
          </p>
        )}
        <ul className="space-y-1.5" aria-label={t("cmp.countriesAria")}>
          {countries.map((c) => (
            <CountryRow key={c.code} c={c} name={country(c.code)} max={maxPrice} germany={de.price} baseline={t("cmp.baseline")} />
          ))}
        </ul>
        {allCountries && countries.some((c) => c.code === "MT") && <p className="mt-2 text-xs text-ink-3">{t("cmp.malta")}</p>}
        <button
          type="button"
          onClick={() => setAllCountries((v) => !v)}
          aria-expanded={allCountries}
          className="mt-2 flex min-h-11 items-center text-sm font-semibold text-accent"
        >
          {t(allCountries ? "cmp.showNeighbours" : "cmp.showEu")}
        </button>
      </Card>

      {/* Taxes */}
      {tax && (
        <Card id="cmp-tax" title={t("cmp.taxTitle")} sub={t("cmp.taxSub", { date: day(data.germanyTax.date) })}>
          <div className="flex h-9 w-full gap-[2px] overflow-hidden rounded-[8px]" aria-hidden="true">
            <div className="bg-ink" style={{ width: `${tax.share}%` }} />
            <div className="flex-1 bg-surface-3" />
          </div>
          <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2 text-sm">
            <div>
              <dt className="flex items-center gap-1.5 text-ink-2">
                <span className="size-2.5 rounded-[3px] bg-ink" aria-hidden="true" />
                {t("cmp.tax")}
              </dt>
              <dd className="tnum font-bold">
                {formatLitrePrice(tax.tax)} <span className="font-medium text-ink-2">({tax.share}%)</span>
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-ink-2">
                <span className="size-2.5 rounded-[3px] bg-surface-3 ring-1 ring-line" aria-hidden="true" />
                {t("cmp.net")}
              </dt>
              <dd className="tnum font-bold">
                {formatLitrePrice(tax.net)} <span className="font-medium text-ink-2">({100 - tax.share}%)</span>
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-meta leading-relaxed text-ink-2">{t("cmp.taxNote")}</p>
        </Card>
      )}

      <p className="pt-5 text-xs leading-relaxed text-ink-3 lg:col-span-2">
        {t("cmp.sourcePrefix")}{" "}
        <a href={data.source.url} target="_blank" rel="noopener" className="underline underline-offset-2">
          Weekly Oil Bulletin
        </a>{" "}
        {t("cmp.sourceSuffix")}
      </p>
      {korea && !korea.sample && <p className="pt-2 text-xs leading-relaxed text-ink-3 lg:col-span-2">{t("kr.source")}</p>}
      {hasHistory && !local?.sample && <p className="pt-2 text-xs leading-relaxed text-ink-3 lg:col-span-2">{t("cmp.localSource")}</p>}
    </div>
  );
}

function CountryRow({ c, name, max, germany, baseline }: { c: RankedCountry; name: string; max: number; germany: number; baseline: string }) {
  const width = `${Math.max(4, (c.price / max) * 100)}%`;
  const bar = c.isGermany ? "bg-accent" : c.isAggregate ? "bg-ink-3/45" : "bg-ink-3/70";
  return (
    <li className={`grid grid-cols-[minmax(5rem,auto)_1fr_auto] items-center gap-2.5 ${c.isGermany ? "font-bold" : ""}`}>
      <span className={`truncate text-sm ${c.isAggregate ? "text-ink-2" : ""}`}>{name}</span>
      <span className="h-2.5 w-full min-w-8 rounded-full bg-surface-2" aria-hidden="true">
        <span className={`block h-full rounded-full ${bar}`} style={{ width }} />
      </span>
      <span className="tnum text-right text-sm whitespace-nowrap">
        {formatLitrePrice(c.price)}
        <span
          className={`ml-1.5 inline-block min-w-[3.25rem] text-right text-xs font-medium ${!c.isGermany && c.price < germany ? "text-low" : "text-ink-2"}`}
        >
          {c.isGermany ? baseline : formatCtDiff(c.diffToGermany)}
        </span>
      </span>
    </li>
  );
}
