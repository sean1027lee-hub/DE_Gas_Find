"use client";
import { useState, type ReactNode } from "react";
import { matchesStation } from "@/lib/discovery";
import { TripSheet } from "./TripSheet";
import { stationAddress, stationTitle } from "./station-text";
import { formatDistance, formatCt, formatLitrePrice } from "@/lib/format";
import { useT } from "@/i18n";
import type { RankResult, SortMode } from "@/lib/pricing";
import { updateSettings, type Place, type Radius } from "@/lib/store";
import { FUEL_LABELS, type Fuel, type Station } from "@/lib/types";
import { Button } from "./Button";
import { SearchIcon, NavigationIcon, ChevronDownIcon, StarIcon } from "./icons";
import { Segmented } from "./Segmented";
import { RowSkeleton, StatusMessage } from "./StatusMessage";
import { StationRow } from "./StationRow";
import { SummarySkeleton } from "./SummaryCard";

interface NearbyListProps {
  origin: Place | null;
  result: RankResult | null;
  loading: boolean;
  fuel: Fuel;
  radiusKm: Radius;
  sort: SortMode;
  favoriteIds: Set<string>;
  onSelect: (station: Station) => void;
  /** Hero card, timing and market context, rendered above the list. */
  top?: ReactNode;
  bottom?: ReactNode;
  target?: number;
}

const NEXT_RADIUS: Record<Radius, Radius | null> = { 2: 5, 5: 10, 10: 25, 25: null };

const LIST = "mx-4 mt-2 divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-surface";

export function NearbyList({ origin, result, loading, fuel, radiusKm, sort, favoriteIds, onSelect, top, bottom, target }: NearbyListProps) {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const [trip, setTrip] = useState(false);
  const [filtered, setFiltered] = useState(false);
  const [showClosed, setShowClosed] = useState(false);

  if (!result) {
    return (
      <div aria-busy="true" aria-label={t("list.loading")}>
        <div className="px-4">
          <SummarySkeleton />
        </div>
        <ul className={`${LIST} mt-4`}>
          {Array.from({ length: 6 }, (_, i) => (
            <RowSkeleton key={i} />
          ))}
        </ul>
      </div>
    );
  }

  const searching = !!query.trim();
  const allowed = ({station}: {station: Station}) => matchesStation(station, query);
  const open = result.open.filter(allowed);
  const closed = result.closed.filter(allowed);
  const unpriced = result.unpriced.filter(allowed);
  const search = (
    <div className="mx-4 mt-3 flex items-center gap-2">
      <label className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-2xl bg-surface-2 px-3 text-ink-2 focus-within:ring-2 focus-within:ring-accent">
        <SearchIcon size={18} className="shrink-0"/>
        <input type="search" className="min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-2 focus:outline-none"
          value={query} onChange={e => { setQuery(e.target.value); setShowClosed(!!e.target.value.trim()); }} aria-label={t("find.find")} placeholder={t("find.find")}/>
      </label>
      {origin && !!result.open.length && <button className="grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent-soft-ink"
        aria-label={t("find.stop")} title={t("find.stop")} onClick={() => setTrip(true)}><NavigationIcon size={21}/></button>}
      {trip && origin && <TripSheet start={origin} stations={result.open} close={() => setTrip(false)} />}
    </div>
  );
  const missing = unpriced.length > 0 && (
    <section className="mt-5">
      <h2 className="px-4 text-sm font-bold text-ink-2">{t("find.unpriced",{fuel:FUEL_LABELS[fuel],n:unpriced.length})}</h2>
      <ul className={LIST}>
        {unpriced.map(({station,distanceKm}) => <li key={station.id}>
          <button className="block w-full px-3 py-3 text-left" onClick={() => onSelect(station)}>
            <strong lang="de">{stationTitle(station)}</strong> · {formatDistance(distanceKm)}
            <span className="block text-sm text-ink-2" lang="de">{stationAddress(station)}</span>
            <span className="text-sm">{t(station.isOpen ? "status.open" : "status.closed")} · {t("find.unknown")}</span>
          </button>
        </li>)}
      </ul>
    </section>
  );
  const nextRadius = NEXT_RADIUS[radiusKm];
  const row = (item: RankResult["open"][number], favorite = favoriteIds.has(item.station.id)) => (
    <StationRow key={item.station.id} item={item} fuel={fuel} favorite={favorite} onSelect={() => onSelect(item.station)} />
  );
  const closedSection = closed.length > 0 && (
    <section className="mt-4">
      <button
        type="button"
        onClick={() => setShowClosed((v) => !v)}
        aria-expanded={showClosed}
        className="mx-4 flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-2"
      >
        {t((showClosed) ? "list.closedHide" : "list.closedShow", { n: closed.length })}
        <ChevronDownIcon size={16} className={showClosed ? "rotate-180" : ""} />
      </button>
      {showClosed && <ul className={`${LIST} mt-1`}>{closed.map((item) => row(item))}</ul>}
    </section>
  );

  if (!result.open.length && !result.closed.length && !result.unpriced.length) {
    return (
      <>
        <StatusMessage
          title={
            closed.length > 0
              ? t("empty.noneOpen", { radius: radiusKm })
              : t("empty.noPrice", { radius: radiusKm, fuel: FUEL_LABELS[fuel] })
          }
          description={nextRadius ? t("empty.widen", { next: nextRadius }) : t("empty.elsewhere")}
          actions={
            nextRadius && (
              <Button onClick={() => updateSettings({ radiusKm: nextRadius })}>{t("empty.widenBtn", { next: nextRadius })}</Button>
            )
          }
        />
        {closedSection}
      </>
    );
  }

  const matches = target ? result.open.filter(item => item.price <= target) : [];
  const active = filtered && !!target;
  const visible = active ? matches.filter(allowed) : open;
  const pinned = [...open, ...closed].filter((r) => favoriteIds.has(r.station.id));

  return (
    <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
      {!searching && top && <div className="px-4">{top}</div>}

      {target && (
        <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-1 rounded-2xl bg-surface px-4 py-2 text-sm">
          <span>{t("pref.target")} · <b>{formatLitrePrice(target)}</b></span>
          <button aria-pressed={active} onClick={() => setFiltered(!filtered)}
            className="min-h-11 rounded-xl bg-accent-soft px-3 font-semibold text-accent-soft-ink">
            {active ? t("pref.all") : t("pref.reached", { n: matches.length })}
          </button>
          {!matches.length && <span className="w-full text-ink-2">{t("pref.gap", { diff: formatCt(result.cheapest!.price - target) })}</span>}
        </div>
      )}

      {search}
      {!searching && !active && pinned.length > 0 && (
        <section aria-labelledby="pinned-heading" className="mt-5">
          <h2 id="pinned-heading" className="flex items-center gap-1.5 px-4 text-sm font-semibold text-ink-2">
            <StarIcon size={15} filled /> {t("tab.favorites")}
          </h2>
          <ul className={LIST}>{pinned.map((item) => row(item, true))}</ul>
        </section>
      )}

      <section aria-labelledby="list-heading" className="mt-3">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4">
          <h2 id="list-heading" className="text-base font-bold text-ink">
            {t("list.openCount", { n: visible.length })}
          </h2>
          <Segmented<SortMode>
            label={t("list.sort")}
            size="sm"
            value={sort}
            onChange={(v) => updateSettings({ sort: v })}
            options={[
              { value: "price", label: t("list.byPrice") },
              { value: "distance", label: t("list.byDistance") },
            ]}
            className="min-w-[10rem] text-sm"
          />
        </div>
        <ul className={LIST} aria-labelledby="list-heading">
          {visible.map((item) => row(item))}
        </ul>
      </section>

      {!visible.length && (active || (!closed.length && !unpriced.length)) && (
        <StatusMessage title={t("find.noMatch")} icon={<SearchIcon size={22} />}
          actions={<Button variant="secondary" onClick={() => { setQuery(""); setFiltered(false); }}>{t("find.clear")}</Button>}/>
      )}
      {!active && closedSection}
      {!active && missing}
      {!searching && <div className="px-4">{bottom}</div>}
    </div>
  );
}
