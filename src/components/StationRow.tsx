"use client";
import { useT } from "@/i18n";
import { formatCtDiff, formatDistance, formatStreet, tidyCase } from "@/lib/format";
import type { RankedStation } from "@/lib/pricing";
import { FUEL_LABELS, type Fuel } from "@/lib/types";
import { toggleFavorite } from "@/lib/store";
import { StarIcon } from "./icons";
import { AnimatedPrice } from "./Price";
import { nameWithoutBrand, stationTitle } from "./station-text";
import { TierBadge } from "./Tier";

interface StationRowProps {
  item: RankedStation;
  fuel: Fuel;
  favorite: boolean;
  onSelect: () => void;
}

/**
 * One station. The whole row is one button whose accessible name is a single
 * sentence ("Aral Heidelberger Str., 1,2 km, Super E10 1,739 Euro, cheapest nearby").
 * With large system text the price wraps under the name instead of squeezing it.
 */
export function StationRow({ item, fuel, favorite, onSelect }: StationRowProps) {
  const { t } = useT();
  const { station, price, distanceKm, diffToMin, tier, isCheapest } = item;
  const closed = !station.isOpen;
  const title = stationTitle(station);
  const subtitle = formatStreet(tidyCase(station.street), station.houseNumber) || nameWithoutBrand(station);
  const brand = title.split(" ")[0].toLowerCase();
  const best = !closed && (isCheapest || diffToMin === 0);
  const hasDistance = Number.isFinite(distanceKm);

  // Closed is already visible text; only add what the screen doesn't say in words.
  const status = closed
    ? ""
    : best
      ? t("a11y.cheapestNearby")
      : `${t("a11y.aboveCheapest", { diff: formatCtDiff(diffToMin).replace("+", "") })} (${t(`tier.${tier}`)})`;

  return (
    <li data-station={station.id} className="flex items-center focus-within:bg-accent-soft">
      <button
        type="button"
        onClick={onSelect}
        className={`flex min-h-[4.75rem] min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 py-3 pr-1 pl-2 text-left transition-colors active:bg-surface-2 ${closed ? "opacity-60" : ""}`}
      >
        <span aria-hidden="true" className="station-mark" data-brand={brand}>
          {brand.length <= 4 ? title.split(" ")[0] : title.slice(0, 2).toUpperCase()}
        </span>
        {/* Accessible name = visible text + hidden connectors, read as one sentence (WCAG 2.5.3). */}
        <span className="flex min-w-[min(100%,5rem)] flex-1 flex-col justify-center gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="block min-w-0 text-base leading-tight [overflow-wrap:anywhere]">
              <strong className="font-semibold" lang="de">
                {title}
              </strong>
              {subtitle && (
                <span className="mt-1 block text-sm text-ink-2" lang="de">
                  {subtitle}
                </span>
              )}
            </span>

          </span>
          <span className="sr-only">, </span>
          <span className="flex flex-wrap items-center gap-x-1.5 text-meta text-ink-2">
            {hasDistance && <span className="tnum">{formatDistance(distanceKm)}</span>}
            {hasDistance && closed && <span>·</span>}
            {closed && <span className="font-medium text-ink">{t("status.closed")}</span>}
            {!closed && !hasDistance && <span>{t("status.open")}</span>}
          </span>
          <span className="sr-only">, {FUEL_LABELS[fuel]} </span>
        </span>
        <span className="ml-auto flex shrink-0 flex-col items-end justify-center gap-1">
          <AnimatedPrice price={price} className="text-price leading-none font-extrabold" />
          <span className="sr-only">
            {status && `, ${status}`}
            {favorite ? `, ${t("a11y.favorite")}` : ""}
          </span>
          <span aria-hidden="true" className="contents">
            {!closed &&
              (best ? (
                <TierBadge tier="low">{t("tier.cheapest")}</TierBadge>
              ) : (
                <TierBadge tier={tier}>
                  <span className="tnum">{formatCtDiff(diffToMin)}</span>
                </TierBadge>
              ))}
          </span>
        </span>
      </button>
      <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full text-ink-3 aria-pressed:text-accent"
        aria-label={t("a11y.favorite") + " · " + title + " " + subtitle}
        aria-pressed={favorite} onClick={() => toggleFavorite(station)}>
        <StarIcon size={19} filled={favorite} />
      </button>
    </li>
  );
}
