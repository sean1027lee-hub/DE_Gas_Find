/**
 * Local price history: weekly price ranges for the user's postcode area (first
 * three digits, "PLZ3"), built from Tankerkönig's historical MTS-K data by
 * scripts/update-local-history.mjs and served from /local-history/*.json.
 *
 * Per week and fuel the files hold the 10th / 50th / 90th percentile of all
 * station prices in the area (hourly samples, so a price counts as long as it was
 * valid) and the median of evening prices (18–21 h). Values are integer
 * thousandths of a euro; missing weeks are null.
 *
 * In mock mode the app shows a clearly labelled *sample* history derived from the
 * national series (`sampleLocalArea`), so the screens can be checked without data.
 */
import { seriesOf, type Benchmarks } from "./benchmarks";
import { distanceKm, type LatLng } from "./geo";
import type { Fuel, Station } from "./types";

export interface LocalSeriesRaw {
  p10: (number | null)[];
  p50: (number | null)[];
  p90: (number | null)[];
  eve: (number | null)[];
}

export interface LocalArea {
  area: string;
  stations: number;
  weeks: string[];
  e5: LocalSeriesRaw;
  e10: LocalSeriesRaw;
  diesel: LocalSeriesRaw;
  /** True for the generated mock-mode sample. Never set for real data. */
  sample?: boolean;
}

export interface LocalIndex {
  generatedAt: string;
  latestWeek: string;
  areas: Record<string, { lat: number; lng: number; stations: number }>;
  aliases: Record<string, string>;
}

export interface LocalPoint {
  date: string;
  /** €/L */
  low: number;
  median: number;
  high: number;
  evening: number | null;
}

/** Weeks with a median, oldest first, in €/L. */
export function localPoints(area: LocalArea, fuel: Fuel): LocalPoint[] {
  const s = area[fuel];
  const out: LocalPoint[] = [];
  area.weeks.forEach((date, i) => {
    const [lo, md, hi] = [s.p10[i], s.p50[i], s.p90[i]];
    if (lo == null || md == null || hi == null) return;
    const ev = s.eve[i];
    out.push({ date, low: lo / 1000, median: md / 1000, high: hi / 1000, evening: ev == null ? null : ev / 1000 });
  });
  return out;
}

function addYears(iso: string, years: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d.toISOString().slice(0, 10);
}

export function localWindow(points: LocalPoint[], years: number): LocalPoint[] {
  if (points.length === 0) return [];
  const from = addYears(points[points.length - 1].date, -years);
  return points.filter((p) => p.date > from);
}

export interface LocalStats {
  latest: LocalPoint;
  /** Mean of the weekly medians. */
  median: number;
  /** Mean of the weekly 10th / 90th percentiles: "usual" cheap and expensive stations. */
  low: number;
  high: number;
  /** Mean of the weekly evening medians, if any. */
  evening: number | null;
  minLow: LocalPoint;
  maxHigh: LocalPoint;
  weeks: number;
  firstDate: string;
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

export function localStats(points: LocalPoint[], years: number): LocalStats | null {
  const win = localWindow(points, years);
  if (win.length < 4) return null;
  const evenings = win.map((p) => p.evening).filter((v): v is number => v !== null);
  let minLow = win[0];
  let maxHigh = win[0];
  for (const p of win) {
    if (p.low < minLow.low) minLow = p;
    if (p.high > maxHigh.high) maxHigh = p;
  }
  return {
    latest: win[win.length - 1],
    median: mean(win.map((p) => p.median)),
    low: mean(win.map((p) => p.low)),
    high: mean(win.map((p) => p.high)),
    evening: evenings.length ? mean(evenings) : null,
    minLow,
    maxHigh,
    weeks: win.length,
    firstDate: win[0].date,
  };
}

/**
 * Where a cheap-station price sits among the area's weekly cheap-station prices
 * (10th percentiles): share of weeks that were cheaper, 0–100. Comparing like with
 * like — today's cheapest nearby vs. the usual cheap end — avoids calling every
 * cheap station "cheap" just because it is below the median.
 */
export function percentileAmongLows(points: LocalPoint[], price: number): number {
  if (points.length === 0) return 50;
  const cheaper = points.filter((p) => p.low < price).length;
  return Math.round((cheaper / points.length) * 100);
}

export interface TodaySpread {
  min: number;
  median: number;
  max: number;
  count: number;
}

/** Live spread of the given prices (open stations in range). */
export function todaySpread(prices: number[]): TodaySpread | null {
  if (prices.length === 0) return null;
  const s = [...prices].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return {
    min: s[0],
    median: s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2,
    max: s[s.length - 1],
    count: s.length,
  };
}

/**
 * The area for the user's position: the most common PLZ3 among the nearest
 * stations (postcodes follow settlement better than straight distance), mapped
 * through the index's aliases; otherwise the nearest area centre within 40 km.
 */
export function resolveArea(index: LocalIndex, origin: LatLng, stations: Station[]): string | null {
  const known = (plz3: string | undefined) => {
    if (!plz3) return null;
    const a = index.aliases[plz3] ?? plz3;
    return index.areas[a] ? a : null;
  };
  const nearest = [...stations]
    .map((s) => ({ s, d: distanceKm(origin, s) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 8);
  const votes = new Map<string, number>();
  for (const { s, d } of nearest) {
    const a = known(/^\d{5}$/.test(s.postCode) ? s.postCode.slice(0, 3) : undefined);
    if (a) votes.set(a, (votes.get(a) ?? 0) + 1 / (1 + d));
  }
  const voted = [...votes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (voted) return voted[0];
  let best: string | null = null;
  let bestD = 40;
  for (const [a, c] of Object.entries(index.areas)) {
    const d = distanceKm(origin, c);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best;
}

/** Small deterministic wobble so the sample does not look like a copy of the national line. */
function wobble(i: number, seed: number): number {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * 0.012;
}

/**
 * Mock-mode sample: the last 3 years of the national series with typical offsets
 * (E10 ≈ E5 − 6 ct like the mock stations, cheap stations −5 ct, expensive +7 ct,
 * evenings −3 ct).
 * Shown only with a "sample" label; never used with live data.
 */
export function sampleLocalArea(b: Benchmarks, area = "642"): LocalArea {
  const petrol = seriesOf(b, "euro95");
  const diesel = seriesOf(b, "diesel");
  const from = addYears(petrol[petrol.length - 1].date, -3);
  const weeks = petrol.filter((p) => p.date > from).map((p) => p.date);
  const byDate = (pts: { date: string; price: number }[]) => new Map(pts.map((p) => [p.date, p.price]));
  const pMap = byDate(petrol);
  const dMap = byDate(diesel);
  const make = (src: Map<string, number>, shift: number, seed: number): LocalSeriesRaw => {
    const s: LocalSeriesRaw = { p10: [], p50: [], p90: [], eve: [] };
    weeks.forEach((w, i) => {
      const nat = src.get(w);
      if (nat == null) {
        s.p10.push(null);
        s.p50.push(null);
        s.p90.push(null);
        s.eve.push(null);
        return;
      }
      const md = nat + shift + wobble(i, seed);
      s.p50.push(Math.round(md * 1000));
      s.p10.push(Math.round((md - 0.05 + wobble(i, seed + 1) / 2) * 1000));
      s.p90.push(Math.round((md + 0.07 + wobble(i, seed + 2)) * 1000));
      s.eve.push(Math.round((md - 0.03) * 1000));
    });
    return s;
  };
  return {
    area,
    stations: 38,
    weeks,
    e5: make(pMap, 0, 1),
    e10: make(pMap, -0.06, 2),
    diesel: make(dMap, 0, 3),
    sample: true,
  };
}

let indexCache: Promise<LocalIndex | null> | null = null;

export function loadLocalIndex(): Promise<LocalIndex | null> {
  indexCache ??= fetch("/local-history/index.json")
    .then((r) => (r.ok ? (r.json() as Promise<LocalIndex>) : null))
    .catch(() => {
      indexCache = null;
      return null;
    });
  return indexCache;
}

const areaCache = new Map<string, Promise<LocalArea | null>>();

export function loadLocalArea(area: string): Promise<LocalArea | null> {
  if (!/^\d{3}$/.test(area)) return Promise.resolve(null);
  let p = areaCache.get(area);
  if (!p) {
    p = fetch(`/local-history/${area}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<LocalArea>) : null))
      .catch(() => {
        areaCache.delete(area);
        return null;
      });
    areaCache.set(area, p);
  }
  return p;
}
