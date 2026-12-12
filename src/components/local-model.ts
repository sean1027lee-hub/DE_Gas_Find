/**
 * What the "local price" views need, computed once: the area's 3-year history if
 * there is one, otherwise today's live spread around the user, plus the national
 * figure as context.
 */
import { benchmarkFuel, seriesOf, verdictFor, type Benchmarks, type Point, type Verdict } from "@/lib/benchmarks";
import { localPoints, localStats, localWindow, percentileAmongLows, type LocalArea, type LocalPoint, type LocalStats, type TodaySpread } from "@/lib/localHistory";
import type { Fuel } from "@/lib/types";

export interface LocalModel {
  /** "history": area file available; "today": only live prices around the user. */
  kind: "history" | "today";
  sample: boolean;
  area: string | null;
  stations: number;
  points: LocalPoint[];
  stats: LocalStats | null;
  today: number | null;
  spread: TodaySpread | null;
  national: Point | null;
  nationalSeries: Point[];
  verdict: Verdict | null;
  percentile: number | null;
  /** Today's cheapest minus the area's usual cheap-station price (€/L). */
  diffToUsualLow: number | null;
}

export function buildLocalModel(
  area: LocalArea | null,
  fuel: Fuel,
  today: number | null,
  spread: TodaySpread | null,
  benchmarks: Benchmarks | null,
): LocalModel | null {
  const nationalSeries = benchmarks ? seriesOf(benchmarks, benchmarkFuel(fuel)) : [];
  const national = nationalSeries.at(-1) ?? null;
  const points = area ? localPoints(area, fuel) : [];
  const stats = localStats(points, 3);
  if (area && stats) {
    const win = localWindow(points, 3);
    const percentile = today !== null ? percentileAmongLows(win, today) : null;
    return {
      kind: "history",
      sample: !!area.sample,
      area: area.area,
      stations: area.stations,
      points,
      stats,
      today,
      spread,
      national,
      nationalSeries,
      verdict: percentile !== null ? verdictFor(percentile) : null,
      percentile,
      diffToUsualLow: today !== null ? today - stats.low : null,
    };
  }
  if (!spread) return null;
  return {
    kind: "today",
    sample: false,
    area: null,
    stations: spread.count,
    points: [],
    stats: null,
    today,
    spread,
    national,
    nationalSeries,
    verdict: null,
    percentile: null,
    diffToUsualLow: null,
  };
}
