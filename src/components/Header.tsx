"use client";
import { LogoMark } from "./Logo";
import { SettingsIcon } from "./icons";
import { useT } from "@/i18n";
import { ageParts, formatClock } from "@/lib/format";
import type { LocationMode } from "@/lib/store";
import { ChevronDownIcon, HomeIcon, LocateIcon, OfflineIcon, PinIcon, RefreshIcon } from "./icons";

interface HeaderProps {
  onSettings: () => void;
  locationLabel: string;
  locationMode: LocationMode | null;
  locating: boolean;
  onLocationClick: () => void;
  fetchedAt: Date | null;
  now: Date;
  refreshing: boolean;
  blocked: boolean;
  stale: boolean;
  offline: boolean;
  onRefresh: () => void;
}

/** Top = information: where, and how fresh the prices are. */
export function Header({
  onSettings,
  locationLabel,
  locationMode,
  locating,
  onLocationClick,
  fetchedAt,
  now,
  refreshing,
  blocked,
  stale,
  offline,
  onRefresh,
}: HeaderProps) {
  const { t } = useT();
  const LocIcon = locationMode === "home" ? HomeIcon : locationMode === "place" ? PinIcon : LocateIcon;
  const time = fetchedAt ? formatClock(fetchedAt) : null;
  const age = fetchedAt ? ageParts(fetchedAt, now) : null;
  const ageText = age ? t(age.key, { n: age.n }) : "";
  const text = !time
    ? refreshing
      ? t("common.loading")
      : "–"
    : offline
      ? t("header.offlineAsOf", { time })
      : stale
        ? t("header.staleRefresh", { age: ageText })
        : t("header.asOf", { time });

  return (

    <div className="flex min-h-14 flex-wrap items-center gap-x-0.5 px-3 py-1">
      <span className="flex items-center text-lg font-extrabold tracking-tight"><LogoMark size={30}/><span className="mr-2 max-[380px]:sr-only">Tankpreis</span></span>
      <button
        type="button"
        onClick={onLocationClick}
        className="flex min-h-11 min-w-20 flex-1 items-center gap-1 rounded-full bg-surface-2 px-2 text-left active:bg-surface-2"
        aria-label={t("header.locationAria", { place: locationLabel })}
      >
        <LocIcon size={19} className={`max-sm:hidden shrink-0 text-accent ${locating ? "animate-spin-slow" : ""}`} />
        <span className="truncate text-sm font-semibold" lang="de">
          {locating ? t("header.locating") : locationLabel}
        </span>
        <ChevronDownIcon size={14} className="shrink-0 text-ink-2" />
      </button>
      <button type="button" aria-label={t("tab.settings")} onClick={onSettings} className="grid size-11 place-items-center"><SettingsIcon size={23}/></button>
      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing || blocked}
        className={`flex min-h-11 min-w-11 justify-center shrink-0 items-center gap-1 rounded-full px-1 text-xs font-medium transition-colors ${
          stale || offline ? "bg-warn-soft text-warn-ink" : "text-ink-2 active:bg-surface-2"
        }`}
        aria-label={time ? t("header.refreshAria", { time, age: ageText }) : t("header.refresh")}
      >
        {offline && <OfflineIcon size={16} />}
        {time && <span aria-hidden="true" className={offline || stale ? "size-2 rounded-full bg-warn-ink" : "size-2 rounded-full bg-low"} />}
        <span className="tnum">{text}</span>
        {!offline && <RefreshIcon size={18} className={refreshing ? "animate-spin-slow" : "hidden sm:block"} />}
      </button>
    </div>

  );
}
