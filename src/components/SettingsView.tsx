"use client";
import { PriceAlert, stopAlert } from "./PriceAlert";
import { LegalLinks } from "./LegalLinks";
import { useState, type ReactNode } from "react";
import { LANG_NAMES, LANGS, persistLangCookie, useT } from "@/i18n";
import type { NavApp } from "@/lib/nav";
import { observationsStore, resetAll, updateSettings, type LangPref, type Place, type Settings, type Theme } from "@/lib/store";
import { FUEL_LABELS, FUELS, FUEL_SHORT_LABELS } from "@/lib/types";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { ChevronRightIcon, HomeIcon } from "./icons";
import { PlaceSearch } from "./PlaceSearch";
import { Segmented } from "./Segmented";
import { PreferenceField } from "./PreferenceField";
import { InstallPanel } from "./ServiceWorker";


/** Optional contact line for the privacy notice (Vercel env NEXT_PUBLIC_CONTACT). */
const CONTACT = process.env.NEXT_PUBLIC_CONTACT?.trim() ?? "";

interface SettingsViewProps {
  settings: Settings;
  currentPosition: Place | null;
}

function Section({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <section className="mt-6 first:mt-0">
      <h2 className="px-4 pb-2 text-base font-bold text-ink">{title}</h2>
      <div className="surface-panel mx-4 divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-surface">{children}</div>
      {note && <p className="px-4 pt-2 text-meta leading-relaxed text-ink-3">{note}</p>}
    </section>
  );
}

export function SettingsView({ settings, currentPosition }: SettingsViewProps) {
  const { t } = useT();
  const [homeOpen, setHomeOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const navLabel = (a: NavApp) => t(a === "apple" ? "nav.apple" : "nav.google");

  return (
    <div className="pb-4">
      <Section title={t("set.fuel")}>
        <div className="p-3">
          <Segmented
            label={t("set.fuel")}
            value={settings.fuel}
            onChange={(v) => updateSettings({ fuel: v })}
            options={FUELS.map((f) => ({ value: f, label: <span lang="de">{FUEL_SHORT_LABELS[f]}</span>, ariaLabel: FUEL_LABELS[f] }))}
          />
        </div>
      </Section>

      <Section title={t("set.home")} note={t("set.homeNote")}>
        <button
          type="button"
          onClick={() => setHomeOpen(true)}
          className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2"
        >
          <HomeIcon size={20} className="shrink-0 text-accent" />
          <span className="min-w-0 flex-1 truncate text-base" lang="de">
            {settings.home.label}
          </span>
          <span className="text-sm text-ink-2">{t("common.change")}</span>
          <ChevronRightIcon size={18} className="text-ink-3" />
        </button>
      </Section>

      <Section title={t("pref.target")} note={t("pref.local")}>
        <PreferenceField key={settings.fuel + String(settings.targets[settings.fuel])}
          label={FUEL_LABELS[settings.fuel] + " · €/L"} value={settings.targets[settings.fuel]}
          min={0.001} max={9.999} digits={3} step={0.01}
          onSave={v => updateSettings({ targets: { ...settings.targets, [settings.fuel]: v } })} />
      </Section>

      <PriceAlert settings={settings} />
      <Section title={t("set.litresTitle")} note={t("set.litresNote", { litres: settings.litres })}>
        <PreferenceField key={settings.litres} label={t("set.litres") + " · L"} value={settings.litres}
          min={10} max={120} digits={0} step={5} required
          onSave={v => { if (v !== undefined) updateSettings({ litres: v }); }} />
        <div className="flex flex-wrap gap-2 px-4 pb-3">
          {[20, 30, 40, 50].map(litres => (
            <button key={litres} aria-pressed={settings.litres === litres}
              className="min-h-11 flex-1 rounded-xl bg-surface-2 text-sm font-bold aria-pressed:bg-accent aria-pressed:text-accent-ink"
              onClick={() => updateSettings({ litres })}>{litres} L</button>
          ))}
        </div>
      </Section>
      <Section title={t("pref.efficiency")} note={t("pref.local")}>
        <div className="px-4 pt-3">
          <Segmented<Settings["efficiencyUnit"]> label={t("pref.efficiency")} value={settings.efficiencyUnit}
            options={[{ value: "L/100 km", label: "L/100 km" }, { value: "km/L", label: "km/L" }]}
            onChange={efficiencyUnit => updateSettings({ efficiencyUnit })} />
        </div>
        <PreferenceField key={settings.efficiencyUnit + String(settings.efficiency)} label={settings.efficiencyUnit}
          value={settings.efficiency && settings.efficiencyUnit === "km/L" ? 100 / settings.efficiency : settings.efficiency}
          min={1} max={100} digits={2} step={0.1}
          onSave={v => updateSettings({ efficiency: v && settings.efficiencyUnit === "km/L" ? 100 / v : v })} />
      </Section>

      <Section title={t("set.nav")}>
        <div className="p-3">
          <Segmented<NavApp>
            label={t("set.nav")}
            value={settings.navApp}
            onChange={(v) => updateSettings({ navApp: v })}
            options={(["apple", "google"] as NavApp[]).map((a) => ({ value: a, label: navLabel(a) }))}
          />
        </div>
      </Section>

      <Section title={t("set.theme")}>
        <div className="p-3">
          <Segmented<Theme>
            label={t("set.theme")}
            value={settings.theme}
            onChange={(v) => updateSettings({ theme: v })}
            options={[
              { value: "system", label: t("set.themeSystem") },
              { value: "light", label: t("set.themeLight") },
              { value: "dark", label: t("set.themeDark") },
            ]}
          />
        </div>
      </Section>

      <Section title={t("set.lang")}>
        <div className="p-3">
          <Segmented<LangPref>
            label={t("set.lang")}
            value={settings.lang}
            onChange={(v) => {
              persistLangCookie(v);
              updateSettings({ lang: v });
            }}
            options={[
              { value: "auto", label: t("set.langAuto") },
              ...LANGS.map((l) => ({ value: l, label: <span lang={l}>{LANG_NAMES[l]}</span>, ariaLabel: LANG_NAMES[l] })),
            ]}
            className="flex-wrap"
          />
        </div>
      </Section>

      <Section title={t("set.a2hs")}>
        <InstallPanel />
      </Section>

      <Section title={t("set.privacy")}>
        <div className="space-y-2 px-4 py-3.5 text-sm leading-relaxed text-ink-2">
          <p>{t("set.privacyStorage")}</p>
          <label className="flex items-start gap-3 rounded-xl bg-surface-2 p-3">
            <input type="checkbox" className="mt-1 size-5 shrink-0" checked={settings.localHistory === true}
              onChange={event => {
                const localHistory = event.target.checked;
                observationsStore.clear();
                updateSettings({ localHistory });
              }} />
            <span>{t("set.historyConsent")}</span>
          </label>
          <p>{t("set.privacyLocation")}</p>
          <p>{t("set.privacyServices")}</p>
          <p>{t("set.privacyNav")}</p>
          <p>{t("set.processing")}</p>
          <LegalLinks />
          <p>{t("set.privacyCookies")}</p>
          {CONTACT && <p>{t("set.privacyContact", { contact: CONTACT })}</p>}
        </div>
      </Section>

      <Section title={t("set.about")}>
        <div className="space-y-2 px-4 py-3.5 text-sm leading-relaxed text-ink-2">
          <p>{t("set.aboutPrices")}</p>
          <p>{t("set.aboutBench")}</p>
          <p>{t("set.aboutMap")}</p>
        </div>
        <div className="p-3">
          <Button variant="secondary" className="w-full !text-high" onClick={() => setConfirmReset(true)}>
            {t("set.reset")}
          </Button>
        </div>
      </Section>

      <BottomSheet open={homeOpen} onClose={() => setHomeOpen(false)} title={t("set.homeChange")}>
        {currentPosition && (
          <Button
            variant="secondary"
            className="mb-4 w-full"
            onClick={() => {
              updateSettings({ home: { ...currentPosition, label: currentPosition.label || t("locsheet.home") } });
              setHomeOpen(false);
            }}
          >
            {t("set.useCurrentAsHome")}
          </Button>
        )}
        <PlaceSearch
          autoFocus
          onPick={(p) => {
            updateSettings({ home: p });
            setHomeOpen(false);
          }}
        />
      </BottomSheet>

      <BottomSheet
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title={t("set.resetTitle")}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirmReset(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              className="flex-1 !bg-high !text-white"
              onClick={async () => {
                try { await stopAlert(); } catch { window.alert(t("push.error")); return; }
                persistLangCookie("auto");
                resetAll();
                setConfirmReset(false);
                window.location.reload();
              }}
            >
              {t("set.resetConfirm")}
            </Button>
          </div>
        }
      >
        <p className="text-ui leading-relaxed text-ink-2">{t("set.resetBody")}</p>
      </BottomSheet>
    </div>
  );
}
