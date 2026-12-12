"use client";
/**
 * Small daily trend of the Korean national average in won (one series, so no
 * legend). Won, not euros, so exchange-rate moves don't look like price moves.
 * The y-range is at least ±1% around the mean so tiny daily changes stay small.
 * Pointer and arrow keys move a marker; the readout above the chart shows the
 * value (and is announced politely).
 */
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n";
import { formatMonthDay } from "@/lib/format";
import { formatKrw } from "@/lib/korea";

interface KoreaTrendProps {
  points: { date: string; price: number }[];
  fuelName: string;
}

const HEIGHT = 64;
const PAD = { top: 6, right: 6, bottom: 6, left: 6 };

export function KoreaTrend({ points, fuelName }: KoreaTrendProps) {
  const { t, lang } = useT();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(160, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const prices = points.map((p) => p.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  const mid = (lo + hi) / 2;
  const half = Math.max((hi - lo) / 2, mid * 0.01);
  const yMin = mid - half;
  const yMax = mid + half;
  const innerW = width - PAD.left - PAD.right;
  const x = (i: number) => PAD.left + (points.length === 1 ? innerW : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * (HEIGHT - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.price).toFixed(1)}`).join("");

  const first = points[0];
  const last = points[points.length - 1];
  const shown = points[active ?? points.length - 1];
  const days = Math.round((Date.parse(last.date) - Date.parse(first.date)) / 86_400_000) + 1;
  const fmt = (v: number) => formatKrw(v, lang);
  const md = (iso: string) => formatMonthDay(iso, lang);

  const indexAt = (clientX: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const f = (clientX - rect.left - PAD.left) / innerW;
    return Math.min(points.length - 1, Math.max(0, Math.round(f * (points.length - 1))));
  };

  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{t("kr.trendTitle", { days })}</h3>
        <p className="tnum text-sm whitespace-nowrap" aria-live="polite">
          <span className="text-ink-2">{md(shown.date)}</span> <span className="font-semibold">{fmt(shown.price)}</span>
        </p>
      </div>
      <div
        ref={wrapRef}
        className="mt-1.5 touch-pan-y select-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent"
        tabIndex={0}
        role="group"
        aria-label={t("kr.trendAria", {
          fuel: fuelName,
          days,
          from: md(first.date),
          first: fmt(first.price),
          to: md(last.date),
          last: fmt(last.price),
          min: fmt(lo),
          max: fmt(hi),
        })}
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
            return Math.min(points.length - 1, Math.max(0, cur + (e.key === "ArrowRight" ? 1 : -1)));
          });
        }}
      >
        <svg width={width} height={HEIGHT} aria-hidden="true" className="block overflow-visible">
          <line x1={PAD.left} x2={width - PAD.right} y1={HEIGHT - 1} y2={HEIGHT - 1} stroke="var(--line)" strokeWidth={1} />
          <path d={path} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {active !== null && (
            <line x1={x(active)} x2={x(active)} y1={0} y2={HEIGHT} stroke="var(--ink-3)" strokeWidth={1} />
          )}
          <circle
            cx={x(active ?? points.length - 1)}
            cy={y(shown.price)}
            r={4}
            fill="var(--ink)"
            stroke="var(--surface)"
            strokeWidth={2}
          />
        </svg>
      </div>
      <div className="tnum mt-1 flex justify-between gap-2 text-xs text-ink-3">
        <span>{md(first.date)}</span>
        <span>{t("kr.trendRange", { min: fmt(lo), max: fmt(hi) })}</span>
        <span>{md(last.date)}</span>
      </div>
    </div>
  );
}
