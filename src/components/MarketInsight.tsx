"use client";
import { useT } from "@/i18n";
import { formatCt, formatLitrePrice, formatMonthDay } from "@/lib/format";
import { FUEL_LABELS, type Fuel } from "@/lib/types";
import { ChevronRightIcon } from "./icons";
import type { LocalModel } from "./local-model";
import { PriceRangeBar, type RangeMarker } from "./PriceRangeBar";
import { TierBadge } from "./Tier";

interface MarketInsightProps {
  model: LocalModel;
  fuel: Fuel;
  onOpen: () => void;
}

const short = (v: number) => formatLitrePrice(v).replace(" €", "");

/**
 * "Is this a good price here?" — the area's usual range over 3 years (or, without
 * history, today's spread around the user) with today's cheapest placed on it.
 * The national average is a small context line, not the headline.
 */
export function MarketInsight({ model, fuel, onOpen }: MarketInsightProps) {
  const { t, lang } = useT();
  const fuelName = FUEL_LABELS[fuel];
  const { stats, spread, today, national } = model;

  const markers: RangeMarker[] = [];
  let low: number;
  let high: number;
  let headline: string;
  let aria: string;
  if (model.kind === "history" && stats) {
    low = stats.low;
    high = stats.high;
    headline = `${short(stats.low)}–${formatLitrePrice(stats.high)}`;
    markers.push({ value: stats.median, label: t("local.bar.median", { price: short(stats.median) }), kind: "median" });
    aria = t("local.bar.aria", {
      fuel: fuelName,
      low: formatLitrePrice(stats.low),
      high: formatLitrePrice(stats.high),
      median: formatLitrePrice(stats.median),
      today: today !== null ? formatLitrePrice(today) : "–",
    });
  } else {
    low = spread!.min;
    high = spread!.max;
    headline = `${short(spread!.min)}–${formatLitrePrice(spread!.max)}`;
    markers.push({ value: spread!.median, label: t("local.bar.middle", { price: short(spread!.median) }), kind: "median" });
    aria = t("local.bar.ariaToday", {
      fuel: fuelName,
      low: formatLitrePrice(spread!.min),
      high: formatLitrePrice(spread!.max),
      median: formatLitrePrice(spread!.median),
    });
  }
  if (today !== null) markers.push({ value: today, label: t("local.bar.today", { price: short(today) }), kind: "today", tier: model.verdict ?? undefined });
  if (national) markers.push({ value: national.price, label: t("local.bar.national", { price: short(national.price) }), kind: "national" });

  const diff = model.diffToUsualLow;
  const todayLine =
    diff === null
      ? t("local.whyHigher")
      : Math.abs(diff) < 0.005
        ? t("local.todaySame")
        : t(diff < 0 ? "local.todayCheaper" : "local.todayPricier", { ct: formatCt(Math.abs(diff)) });

  return (
    <button
      type="button"
      onClick={onOpen}
      className="mt-2 block w-full rounded-[var(--radius-card)] bg-surface px-4 pt-3 pb-3.5 text-left active:bg-surface-2"
    >
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-meta text-ink-2">
          {t(model.kind === "history" ? "local.title" : "local.titleToday", { fuel: fuelName })}
        </span>
        {model.sample && <span className="rounded-md bg-warn-soft px-1.5 py-0.5 text-xs font-bold text-warn-ink">{t("local.sample")}</span>}
        <ChevronRightIcon size={18} className="shrink-0 text-ink-3" />
      </span>
      <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-title font-extrabold tracking-[-0.02em] text-ink">{headline}</span>
        <span className="text-xs text-ink-2">
          {model.kind === "history" ? t("local.sub3y", { n: model.stations }) : t("local.subToday", { n: model.stations })}
        </span>
      </span>
      <span className="mt-2 block">
        <PriceRangeBar low={low} high={high} markers={markers} ariaLabel={aria} />
      </span>
      <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta">
        {model.verdict && <TierBadge tier={model.verdict}>{t("local.verdict", { verdict: t(`verdict.${model.verdict}`) })}</TierBadge>}
        <span className={model.kind === "history" ? "font-semibold text-ink" : "text-ink-2"}>{todayLine}</span>
      </span>
      {national && (
        <span className="mt-1 block text-xs text-ink-3">
          {t("local.nationalLine", { price: formatLitrePrice(national.price), date: formatMonthDay(national.date, lang) })}
        </span>
      )}
    </button>
  );
}
