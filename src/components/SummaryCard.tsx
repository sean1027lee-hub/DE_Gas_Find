"use client";
import { useT } from "@/i18n";
import { formatCt, formatDistance, formatEuro, formatLitrePrice } from "@/lib/format";
import { navUrl, type NavApp } from "@/lib/nav";
import { savingsFor, type RankedStation } from "@/lib/pricing";
import { FUEL_LABELS, type Fuel } from "@/lib/types";
import { NavigationIcon } from "./icons";
import { AnimatedPrice } from "./Price";
import { nameWithoutBrand, stationTitle } from "./station-text";

interface HeroCardProps {
  cheapest: RankedStation;
  maximum: number;
  average: number | null;
  count: number;
  fuel: Fuel;
  radiusKm: number;
  litres: number;
  stale: boolean;
  navApp: NavApp;
  onSelect: () => void;
}

/**
 * The answer to "where is it cheapest?", styled like a price sign. The top part
 * opens details; directions are one tap away in the footer.
 */
export function HeroCard({ maximum, cheapest, average, count, fuel, radiusKm, litres, stale, navApp, onSelect }: HeroCardProps) {
  const { t } = useT();
  const { station, price, distanceKm } = cheapest;
  const savings = average !== null ? savingsFor(price, average, litres) : 0;
  const perLitre = average !== null ? average - price : 0;
  const subtitle = station.brand ? nameWithoutBrand(station) : "";
  const name = `${stationTitle(station)} ${subtitle}`.trim();
  const app = t(navApp === "apple" ? "nav.apple" : "nav.google");

  const position = maximum > price && average !== null ? (average - price) / (maximum - price) : null;

  return (
    <section aria-labelledby="hero-label" className={stale ? "opacity-80" : ""}>
      <button type="button" onClick={onSelect} className="hero-main" aria-describedby="hero-saving">
        <span className="hero-drop" aria-hidden="true" />
        {position !== null && (
          <svg className="speedometer" viewBox="0 0 340 177" aria-hidden="true">
            <path d="M12 170 A158 158 0 0 1 328 170" fill="none" stroke="#333c32" strokeWidth="10" />
            <path d="M12 170 A158 158 0 0 1 328 170" fill="none" stroke="currentColor"
              strokeWidth="10" pathLength="100" strokeDasharray={position * 100 + " 100"} />
            {Array.from({ length: 61 }, (_, i) => <path key={i} d={i % 5 ? "M12 170h5" : "M12 170h12"}
              transform={`rotate(${i * 3} 170 170)`} stroke="#101412" strokeWidth="1.5" />)}
            <circle cx="12" cy="170" r="7" stroke="white" strokeWidth="2" fill="currentColor"
              transform={`rotate(${position * 180} 170 170)`} />
          </svg>
        )}
        <span id="hero-label">{t("hero.label", { fuel: FUEL_LABELS[fuel], radius: radiusKm })}</span>
        <span className="hero-digits">
          <AnimatedPrice price={price} label={t("a11y.cheapestNearby")} />
          <span className="text-xl font-bold">€/L</span>
        </span>
        <span className="block text-base font-bold [overflow-wrap:anywhere]" lang="de">{name}</span>
        <span className="block text-sm text-ink-2">{formatDistance(distanceKm)} · {t("status.open")}</span>
        {position !== null && average !== null && (
          <span className="gauge-key hidden justify-between text-xs text-ink-2 dark:flex">
            <span>{formatLitrePrice(price)}</span>
            <span className="text-accent">● {t("hero.avg")} {formatLitrePrice(average)}</span>
            <span>{formatLitrePrice(maximum)}</span>
          </span>
        )}
        <span className="sr-only">{t("hero.details")}</span>
      </button>
      <p id="hero-saving" className="mb-3 text-sm font-medium text-ink-2">
        {count <= 1 ? t("hero.onlyOne") : savings <= 0 ? t("hero.allSame")
          : t("hero.saving", { ct: formatCt(perLitre), litres, euro: formatEuro(savings) })}
      </p>
      <a href={navUrl(navApp, station, name)} target="_blank" rel="noopener"
        aria-label={t("hero.navigateAria", { name, app })}
        className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent text-lg font-bold text-accent-ink active:opacity-85">
        <NavigationIcon size={21}/>{t("hero.navigate")}
      </a>
    </section>
  );
}

export function SummarySkeleton() {
  return (
    <div className="rounded-[var(--radius-card)] bg-board p-4 ring-1 ring-board-line" aria-hidden="true">
      <div className="h-3.5 w-44 rounded bg-board-line" />
      <div className="mt-3 h-12 w-48 rounded bg-board-line" />
      <div className="mt-3 h-4 w-56 rounded bg-board-line" />
      <div className="mt-5 h-4 w-64 rounded bg-board-line" />
    </div>
  );
}
