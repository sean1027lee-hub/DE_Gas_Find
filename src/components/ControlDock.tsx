"use client";
import { useT } from "@/i18n";
import { RADII, updateSettings, type Radius } from "@/lib/store";
import { FUEL_LABELS, FUELS, FUEL_SHORT_LABELS, type Fuel } from "@/lib/types";
import { Segmented } from "./Segmented";

export function ControlDock({ fuel, radiusKm }: { fuel: Fuel; radiusKm: Radius }) {
  const { t } = useT();
  return (
    <section aria-label={t("dock.region")} className="fuel-strip flex items-center gap-2 px-4 pb-2">
      <Segmented label={t("dock.fuel")} value={fuel} onChange={(v) => updateSettings({ fuel: v })}
        options={FUELS.map(f => ({ value: f, label: FUEL_SHORT_LABELS[f], ariaLabel: FUEL_LABELS[f] }))}
        className="flex-1" />
      <select aria-label={t("dock.radiusLabel")} value={radiusKm}
        className="min-h-11 rounded-xl bg-surface-2 px-1 text-sm font-bold"
        onChange={e => updateSettings({radiusKm: Number(e.target.value) as Radius})}>
        {RADII.map(r => <option key={r} value={r}>{r} km</option>)}
      </select>
    </section>
  );
}
