"use client";
/**
 * Weekly price chart.
 * - Main line (accent): the local median, or the national average when there is
 *   no local history.
 * - Optional band: the local usual range (10th–90th percentile of stations).
 * - Optional reference line (thin grey): the national average, for context.
 * - Dashed reference line: the period average of the main line.
 * - Today marker at the right edge and a direct label on the period high.
 * Gaps longer than ~10 days break the line instead of bridging them.
 * Crosshair + tooltip on hover, arrow keys on focus; every value stays reachable
 * through the stats and the table next to the chart.
 */
import { useId, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/i18n";
import { formatIsoDate, formatLitrePrice } from "@/lib/format";

export interface ChartPoint {
  date: string;
  price: number;
  low?: number;
  high?: number;
  evening?: number | null;
}

interface TrendChartProps {
  points: ChartPoint[];
  average: number;
  label: string;
  /** National weekly average, drawn thin and grey for context. */
  reference?: { date: string; price: number }[];
  /** Today's price (e.g. cheapest nearby), marked at the right edge. */
  today?: { price: number; label: string } | null;
  /** Labels for the tooltip rows. */
  names: { main: string; band?: string; reference?: string; evening?: string };
}

const HEIGHT = 236;
const M = { top: 26, right: 16, bottom: 26, left: 44 };
const GAP_MS = 10 * 86_400_000;

function niceStep(range: number): number {
  const raw = range / 4;
  const steps = [0.05, 0.1, 0.2, 0.25, 0.5, 1];
  return steps.find((s) => s >= raw) ?? 1;
}

const ms = (iso: string) => new Date(`${iso}T00:00:00Z`).getTime();

/** Splits a series where consecutive weeks are further apart than GAP_MS. */
function segments<T extends { date: string }>(pts: T[]): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
  for (const p of pts) {
    if (cur.length && ms(p.date) - ms(cur[cur.length - 1].date) > GAP_MS) {
      out.push(cur);
      cur = [];
    }
    cur.push(p);
  }
  if (cur.length) out.push(cur);
  return out;
}

export function TrendChart({ points, average, label, reference, today, names }: TrendChartProps) {
  const { t, lang } = useT();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(240, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const refInWindow = useMemo(() => {
    if (!reference || points.length === 0) return [];
    const from = points[0].date;
    return reference.filter((p) => p.date >= from);
  }, [reference, points]);

  const refByDate = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of refInWindow) m.set(ms(p.date), p.price);
    return m;
  }, [refInWindow]);

  const hasBand = points.some((p) => p.low !== undefined && p.high !== undefined);
  const todayX = today ? 14 : 0;

  const geo = useMemo(() => {
    const values = [average, ...points.flatMap((p) => [p.price, p.low ?? p.price, p.high ?? p.price]), ...refInWindow.map((p) => p.price)];
    if (today) values.push(today.price);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const step = niceStep(hi - lo || 0.1);
    const yMin = Math.floor(lo / step) * step;
    const yMax = Math.ceil(hi / step) * step;
    const innerW = width - M.left - M.right - todayX;
    const innerH = HEIGHT - M.top - M.bottom;
    const t0 = ms(points[0].date);
    const t1 = ms(points[points.length - 1].date);
    const x = (iso: string) => M.left + ((ms(iso) - t0) / Math.max(1, t1 - t0)) * innerW;
    const y = (v: number) => M.top + (1 - (v - yMin) / (yMax - yMin || 1)) * innerH;
    const line = (pts: { date: string; price: number }[]) =>
      segments(pts)
        .map((seg) => seg.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.price).toFixed(1)}`).join(""))
        .join("");
    const path = line(points);
    const area = segments(points).map(seg =>
      line(seg) + `L${x(seg[seg.length-1].date)},${HEIGHT-M.bottom} L${x(seg[0].date)},${HEIGHT-M.bottom}Z`
    ).join("");
    const refPath = refInWindow.length ? line(refInWindow) : "";
    const bandPath = hasBand
      ? segments(points.filter((p) => p.low !== undefined && p.high !== undefined))
          .map((seg) => {
            const upper = seg.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.high!).toFixed(1)}`).join("");
            const lower = [...seg]
              .reverse()
              .map((p) => `L${x(p.date).toFixed(1)},${y(p.low!).toFixed(1)}`)
              .join("");
            return `${upper}${lower}Z`;
          })
          .join("")
      : "";
    const yTicks: number[] = [];
    for (let v = yMin; v <= yMax + 1e-9; v += step) yTicks.push(Math.round(v * 1000) / 1000);

    const spanYears = (t1 - t0) / (365.25 * 86_400_000);
    const xTicks: { x: number; label: string }[] = [];
    const startYear = new Date(points[0].date).getUTCFullYear();
    const endYear = new Date(points[points.length - 1].date).getUTCFullYear();
    if (spanYears > 1.5) {
      const every = spanYears > 6 ? 2 : 1;
      for (let yr = startYear + 1; yr <= endYear; yr++) {
        if ((endYear - yr) % every) continue;
        xTicks.push({ x: x(`${yr}-01-01`), label: String(yr) });
      }
    } else {
      for (let yr = startYear; yr <= endYear; yr++) {
        for (const m of [1, 4, 7, 10]) {
          const iso = `${yr}-${String(m).padStart(2, "0")}-01`;
          const tt = ms(iso);
          if (tt <= t0 || tt >= t1) continue;
          const month = new Intl.DateTimeFormat(lang === "ko" ? "ko-KR" : lang === "de" ? "de-DE" : "en-GB", {
            month: "short",
            timeZone: "UTC",
          }).format(new Date(`${iso}T12:00:00Z`));
          xTicks.push({ x: x(iso), label: m === 1 ? `${yr}` : month });
        }
      }
    }

    // Direct label on the period high of the main line.
    let maxI = 0;
    points.forEach((p, i) => p.price > points[maxI].price && (maxI = i));
    return { x, y, area, path, refPath, bandPath, yTicks, xTicks, innerW, maxI };
  }, [points, average, width, lang, refInWindow, hasBand, today, todayX]);

  const indexAt = (clientX: number) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    const px = clientX - rect.left;
    let best = 0;
    let bestD = Infinity;
    points.forEach((p, i) => {
      const d = Math.abs(geo.x(p.date) - px);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  };

  const refAt = (iso: string): number | null => {
    const tt = ms(iso);
    for (const d of [0, -1, 1, -2, 2, -3, 3]) {
      const v = refByDate.get(tt + d * 86_400_000);
      if (v !== undefined) return v;
    }
    return null;
  };

  const fillId = useId();
  const last = points[points.length - 1];
  const maxP = points[geo.maxI];
  const activePoint = active !== null ? points[active] : null;
  const activeRef = activePoint && reference ? refAt(activePoint.date) : null;
  const tipW = 168;
  const tipLeft = activePoint ? Math.min(Math.max(geo.x(activePoint.date), tipW / 2), width - tipW / 2) : 0;
  const maxLabel = formatLitrePrice(maxP.price);
  const maxLabelX = Math.min(Math.max(geo.x(maxP.date), M.left + 24), width - M.right - todayX - 24);
  const todayCx = width - M.right - 4;

  return (
    <div
      ref={wrapRef}
      className="relative touch-pan-y select-none outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:rounded-lg"
      tabIndex={0}
      role="group"
      aria-label={`${label}. ${t("chart.keysHint")}`}
      onPointerMove={(e) => setActive(indexAt(e.clientX))}
      onPointerDown={(e) => setActive(indexAt(e.clientX))}
      onPointerLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
        e.preventDefault();
        setActive((i) => {
          const cur = i ?? points.length - 1;
          if (e.key === "Home") return 0;
          if (e.key === "End") return points.length - 1;
          const step = e.shiftKey ? 4 : 1;
          return Math.min(points.length - 1, Math.max(0, cur + (e.key === "ArrowRight" ? step : -step)));
        });
      }}
    >
      <svg width={width} height={HEIGHT} aria-hidden="true" className="block overflow-visible">
        {geo.yTicks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={width - M.right} y1={geo.y(v)} y2={geo.y(v)} stroke="var(--line)" strokeWidth={1} />
            <text x={M.left - 8} y={geo.y(v) + 4} textAnchor="end" fontSize={11} fill="var(--ink-3)" className="tnum">
              {v.toFixed(2).replace(".", ",")}
            </text>
          </g>
        ))}
        {geo.xTicks.map((tk) => (
          <text key={tk.label + tk.x} x={tk.x} y={HEIGHT - 6} textAnchor="middle" fontSize={11} fill="var(--ink-3)" className="tnum">
            {tk.label}
          </text>
        ))}
        <defs>
          <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="var(--accent)" stopOpacity=".18"/>
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0"/>
          </linearGradient>
        </defs>
        {!geo.bandPath && <path d={geo.area} fill={`url(#${fillId})`} />}
        {geo.bandPath && <path d={geo.bandPath} fill="var(--band)" stroke="none" />}
        {geo.refPath && (
          <path d={geo.refPath} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeLinejoin="round" strokeOpacity={0.75} />
        )}
        <line
          x1={M.left}
          x2={width - M.right - todayX}
          y1={geo.y(average)}
          y2={geo.y(average)}
          stroke="var(--ink-2)"
          strokeWidth={1.5}
          strokeDasharray="6 4"
        />
        <path d={geo.path} fill="none" stroke="var(--accent)" strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
        {/* Period high, labelled directly */}
        <circle cx={geo.x(maxP.date)} cy={geo.y(maxP.price)} r={3} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
        <text
          x={maxLabelX}
          y={geo.y(maxP.price) - 9}
          textAnchor="middle"
          fontSize={11}
          fontWeight={600}
          fill="var(--ink-2)"
          className="tnum"
          stroke="var(--surface)"
          strokeWidth={3}
          paintOrder="stroke"
        >
          {t("chart.peak", { price: maxLabel })}
        </text>
        <circle cx={geo.x(last.date)} cy={geo.y(last.price)} r={4.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
        {today && (
          <g>
            <line
              x1={geo.x(last.date)}
              x2={todayCx}
              y1={geo.y(today.price)}
              y2={geo.y(today.price)}
              stroke="var(--ink)"
              strokeWidth={1}
              strokeOpacity={0.35}
            />
            <rect
              x={todayCx - 5}
              y={geo.y(today.price) - 5}
              width={10}
              height={10}
              transform={`rotate(45 ${todayCx} ${geo.y(today.price)})`}
              fill="var(--ink)"
              stroke="var(--surface)"
              strokeWidth={2}
            />
            <text
              x={todayCx + 4}
              y={geo.y(today.price) + (geo.y(last.price) <= geo.y(today.price) || geo.y(today.price) < M.top + 20 ? 20 : -11)}
              textAnchor="end"
              fontSize={11}
              fontWeight={700}
              fill="var(--ink)"
              className="tnum"
              stroke="var(--surface)"
              strokeWidth={3}
              paintOrder="stroke"
            >
              {today.label}
            </text>
          </g>
        )}
        {activePoint && (
          <>
            <line
              x1={geo.x(activePoint.date)}
              x2={geo.x(activePoint.date)}
              y1={M.top}
              y2={HEIGHT - M.bottom}
              stroke="var(--ink-3)"
              strokeWidth={1}
            />
            <circle
              cx={geo.x(activePoint.date)}
              cy={geo.y(activePoint.price)}
              r={5}
              fill="var(--accent)"
              stroke="var(--surface)"
              strokeWidth={2}
            />
          </>
        )}
      </svg>
      {activePoint && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-[10px] bg-surface px-3 py-2 text-left shadow-[0_2px_12px_rgb(0_0_0/0.18)] ring-1 ring-line"
          style={{ left: tipLeft, width: tipW }}
        >
          <div className="tnum text-xs text-ink-2">{t("chart.week", { date: formatIsoDate(activePoint.date) })}</div>
          <dl className="tnum mt-1 space-y-0.5 text-xs">
            <TipRow swatch="line" label={names.main} value={formatLitrePrice(activePoint.price)} strong />
            {activePoint.low !== undefined && activePoint.high !== undefined && names.band && (
              <TipRow
                swatch="band"
                label={names.band}
                value={`${formatLitrePrice(activePoint.low).replace(" €", "")}–${formatLitrePrice(activePoint.high)}`}
              />
            )}
            {activePoint.evening != null && names.evening && (
              <TipRow swatch="none" label={names.evening} value={formatLitrePrice(activePoint.evening)} />
            )}
            {activeRef !== null && names.reference && <TipRow swatch="ref" label={names.reference} value={formatLitrePrice(activeRef)} />}
          </dl>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {activePoint
          ? t("chart.weekSr", { date: formatIsoDate(activePoint.date), price: formatLitrePrice(activePoint.price) }) +
            (activePoint.low !== undefined && activePoint.high !== undefined
              ? ` · ${t("chart.rangeSr", { low: formatLitrePrice(activePoint.low), high: formatLitrePrice(activePoint.high) })}`
              : "")
          : ""}
      </p>
    </div>
  );
}

function TipRow({ swatch, label, value, strong }: { swatch: "line" | "band" | "ref" | "none"; label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="flex w-3 justify-center" aria-hidden="true">
        {swatch === "line" && <span className="h-0.5 w-3 rounded-full bg-accent" />}
        {swatch === "band" && <span className="h-2 w-3 rounded-[2px] bg-[var(--band)]" />}
        {swatch === "ref" && <span className="h-0.5 w-3 rounded-full bg-ink-3" />}
      </span>
      <dt className="min-w-0 flex-1 truncate text-ink-2">{label}</dt>
      <dd className={strong ? "font-bold text-ink" : "font-semibold text-ink"}>{value}</dd>
    </div>
  );
}
