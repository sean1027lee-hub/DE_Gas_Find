"use client";
import { useT, type MessageKey } from "@/i18n";
import { NearbyIcon, MapIcon, StarIcon, TrendIcon } from "./icons";

export type Tab = "nearby" | "compare" | "favorites" | "settings";

type Destination = Tab | "map";
const TABS: { id: Destination; label: MessageKey; Icon: typeof NearbyIcon }[] = [
  { id: "nearby", label: "tab.nearby", Icon: NearbyIcon },
  { id: "map", label: "dock.map", Icon: MapIcon },
  { id: "favorites", label: "tab.favorites", Icon: StarIcon },
  { id: "compare", label: "tab.compare", Icon: TrendIcon },
];

export function TabBar({ desktop, tab, onChange, favoriteCount }: { desktop: boolean; tab: Destination; onChange: (t: Destination) => void; favoriteCount: number }) {
  const { t } = useT();
  return (
    <nav aria-label={t("tab.nav")} className="pb-safe bg-surface border-t border-line">
      <ul className="flex">
        {TABS.filter(item => !desktop || item.id !== "map").map(({ id, label, Icon }) => {
          const active = id === tab;
          return (
            <li key={id} className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onChange(id)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[3.375rem] w-full flex-col items-center justify-center gap-0.5 px-1 text-2xs font-semibold ${
                  active ? "text-accent" : "text-ink-2"
                }`}
              >
                <Icon size={23} strokeWidth={active ? 2.2 : 1.9} />
                <span className="max-w-full truncate">
                  {t(label)}
                  {id === "favorites" && favoriteCount > 0 && <span className="sr-only"> {t("tab.favCount", { n: favoriteCount })}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
