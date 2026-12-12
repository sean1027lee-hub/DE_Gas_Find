"use client";
/**
 * One horizontal price scale that answers "where does this price sit?":
 * a soft band for the usual range, a tick for the usual (median) price, a hollow
 * ring for the national average and a solid dot for today's price.
 * Labels sit above (today) and below (references); when two would overlap the
 * later one moves to the free row, so nothing collides at 320 px.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { PriceTier } from "@/lib/pricing";
import { TierIcon } from "./Tier";

export interface RangeMarker {
  value: number;
  /** Short label, e.g. "오늘 최저 1,889". */
  label: string;
  kind: "today" | "median" | "national";
  tier?: PriceTier;
}

interface PriceRangeBarProps {
  low: number;
  high: number;
  markers: RangeMarker[];
  ariaLabel: string;
  tone?: "surface" | "board";
}

const DOT: Record<PriceTier, string> = {
  low: "bg-low-solid",
  mid: "bg-mid-solid ring-mid",
  high: "bg-high-solid",
};

/** Rough label width at 12 px (digits and Hangul are wider than latin text). */
function labelWidth(text: string): number {
  let w = 10;
  for (const ch of text) w += /[ㄱ-힝]/.test(ch) ? 12 : /[0-9]/.test(ch) ? 7.2 : 6.4;
  return w;
}

type Row = "top" | "bottom" | "bottom2";

export function PriceRangeBar({ low, high, markers, ariaLabel, tone = "surface" }: PriceRangeBarProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 320));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(() => {
    const values = [low, high, ...markers.map((m) => m.value)];
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    const pad = Math.max(0.01, (hi - lo) * 0.14);
    lo -= pad;
    hi += pad;
    const x = (v: number) => ((v - lo) / (hi - lo)) * width;

    // Greedy label placement: today on top, references below, move on overlap.
    const placed: { row: Row; left: number; right: number }[] = [];
    const order = [...markers].sort((a, b) => (a.kind === "today" ? -1 : b.kind === "today" ? 1 : a.kind === "median" ? -1 : 1));
    const labels = order.map((m) => {
      const w = labelWidth(m.label);
      const cx = x(m.value);
      const left = Math.min(Math.max(cx - w / 2, 0), Math.max(0, width - w));
      const span = { left: left - 6, right: left + w + 6 };
      const prefs: Row[] = m.kind === "today" ? ["top", "bottom", "bottom2"] : ["bottom", "top", "bottom2"];
      const row =
        prefs.find((r) => !placed.some((p) => p.row === r && p.left < span.right && span.left < p.right)) ?? "bottom2";
      placed.push({ row, ...span });
      return { m, cx, left, w, row };
    });
    const rows = new Set(labels.map((l) => l.row));
    return { x, labels, hasTop: rows.has("top"), hasBottom2: rows.has("bottom2") };
  }, [low, high, markers, width]);

  const board = tone === "board";
  const track = board ? "bg-board-line" : "bg-surface-2";
  const band = board ? "bg-board-ink/35" : "bg-accent-soft ring-1 ring-inset ring-accent/25";
  const labelInk = board ? "text-board-ink-2" : "text-ink-2";
  const strongInk = board ? "text-board-ink" : "text-ink";
  const ringSurface = board ? "ring-board" : "ring-surface";
  const top = layout.hasTop ? 22 : 4;
  const trackTop = top + 8;
  const height = trackTop + 10 + 8 + 18 + (layout.hasBottom2 ? 18 : 0);
  const rowY: Record<Row, number> = { top: 0, bottom: trackTop + 18, bottom2: trackTop + 36 };

  return (
    <div ref={ref} role="img" aria-label={ariaLabel} className="relative w-full select-none" style={{ height }}>
      <div className={`absolute inset-x-0 h-2.5 rounded-full ${track}`} style={{ top: trackTop }} />
      <div
        className={`absolute h-2.5 rounded-full ${band}`}
        style={{ top: trackTop, left: layout.x(low), width: Math.max(4, layout.x(high) - layout.x(low)) }}
      />
      {layout.labels.map(({ m, cx, left, row }) => (
        <div key={m.kind}>
          {m.kind === "median" && (
            <span
              className={`absolute w-0.5 -translate-x-1/2 rounded-full ${board ? "bg-board-ink" : "bg-ink-2"}`}
              style={{ left: cx, top: trackTop - 5, height: 20 }}
            />
          )}
          {m.kind === "national" && (
            <span
              className={`absolute size-3 -translate-x-1/2 rounded-full border-2 ${board ? "border-board-ink-2 bg-board" : "border-ink-3 bg-surface"}`}
              style={{ left: cx, top: trackTop - 1 }}
            />
          )}
          {m.kind === "today" && (
            <span
              className={`absolute size-4 -translate-x-1/2 rounded-full ring-2 ${m.tier ? DOT[m.tier] : board ? "bg-board-ink" : "bg-ink"} ${m.tier === "mid" ? "" : ringSurface}`}
              style={{ left: cx, top: trackTop - 3 }}
            />
          )}
          <span
            className={`tnum absolute flex items-center gap-1 text-xs leading-[18px] whitespace-nowrap ${
              m.kind === "today" ? `font-bold ${strongInk}` : `font-medium ${labelInk}`
            }`}
            style={{ left, top: rowY[row] }}
          >
            {m.kind === "today" && m.tier && <TierIcon tier={m.tier} size={10} />}
            {m.label}
          </span>
        </div>
      ))}
    </div>
  );
}
