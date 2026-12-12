/**
 * South Korea comparison: national average prices from Opinet (KNOC) and the ECB
 * KRW reference rate, written to /data/korea.json by scripts/update-korea.mjs.
 * The file only exists once the OPINET_API_KEY secret is set; without it the
 * card stays hidden. Mock mode can preview a labelled sample (?scenario=korea).
 */
import type { Fuel } from "./types";

export interface KoreaData {
  generatedAt: string;
  /** Opinet trade date (YYYY-MM-DD). */
  date: string;
  /** KRW per litre. */
  prices: { gasoline: number; premium: number | null; diesel: number };
  diff: { gasoline: number | null; premium: number | null; diesel: number | null };
  recent: { gasoline: { date: string; price: number }[]; diesel: { date: string; price: number }[] };
  fx: { date: string; krwPerEur: number };
  history: { date: string; gasoline?: number | null; diesel?: number | null; krwPerEur?: number }[];
  /** Generated preview data, never set for real data. */
  sample?: boolean;
}

export type KoreaFuel = "gasoline" | "diesel";

/** Korean regular gasoline (RON 91–94) is the closest grade to Super E10/E5. */
export function koreaFuel(fuel: Fuel): KoreaFuel {
  return fuel === "diesel" ? "diesel" : "gasoline";
}

export interface KoreaComparison {
  fuel: KoreaFuel;
  krw: number;
  /** Korean price converted to €/L. */
  eur: number;
  krwPerEur: number;
  /** Korea minus the reference (€/L); negative = Korea cheaper. */
  diffToToday: number | null;
  diffToNational: number | null;
  /** Change over the last week in KRW, if 7-day data is there. */
  weekChangeKrw: number | null;
}

export function compareKorea(k: KoreaData, fuel: Fuel, today: number | null, national: number | null): KoreaComparison {
  const kf = koreaFuel(fuel);
  const krw = k.prices[kf];
  const eur = krw / k.fx.krwPerEur;
  const recent = k.recent[kf] ?? [];
  const first = recent[0];
  const last = recent[recent.length - 1];
  return {
    fuel: kf,
    krw,
    eur,
    krwPerEur: k.fx.krwPerEur,
    diffToToday: today !== null ? eur - today : null,
    diffToNational: national !== null ? eur - national : null,
    weekChangeKrw: first && last && first.date !== last.date ? Math.round(last.price - first.price) : null,
  };
}

/** "1.725원" / "1.725 ₩" / "₩1,725" — whole won, as on Korean price boards. */
export function formatKrw(value: number, lang: string): string {
  const n = Math.round(value);
  if (lang === "ko") return `${n.toLocaleString("ko-KR")}원`;
  if (lang === "de") return `${n.toLocaleString("de-DE")} ₩`;
  return `₩${n.toLocaleString("en-GB")}`;
}

/**
 * Mock-mode preview with typical values (late 2026 order of magnitude). Shown
 * only with a "sample" label.
 */
export function sampleKorea(today = new Date()): KoreaData {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const day = (n: number) => iso(new Date(today.getTime() - n * 86_400_000));
  const week = (base: number, step: number) => [6, 5, 4, 3, 2, 1, 0].map((n) => ({ date: day(n), price: base + n * step }));
  return {
    generatedAt: today.toISOString(),
    date: day(0),
    prices: { gasoline: 1725.4, premium: 1990.2, diesel: 1601 },
    diff: { gasoline: -2.1, premium: -1, diesel: -1.5 },
    recent: { gasoline: week(1725.4, 2.2), diesel: week(1601, 1.8) },
    fx: { date: day(1), krwPerEur: 1478.2 },
    history: [],
    sample: true,
  };
}

let cache: Promise<KoreaData | null> | null = null;

export function loadKorea(): Promise<KoreaData | null> {
  cache ??= fetch("/data/korea.json")
    .then((r) => (r.ok ? (r.json() as Promise<KoreaData>) : null))
    .catch(() => {
      cache = null;
      return null;
    });
  return cache;
}
