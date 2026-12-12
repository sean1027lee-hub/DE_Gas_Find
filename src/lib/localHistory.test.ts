import { describe, expect, it } from "vitest";
import data from "@/data/benchmarks.json";
import type { Benchmarks } from "./benchmarks";
import {
  localPoints,
  localStats,
  percentileAmongLows,
  resolveArea,
  sampleLocalArea,
  todaySpread,
  type LocalArea,
  type LocalIndex,
} from "./localHistory";
import type { Station } from "./types";

const area: LocalArea = {
  area: "642",
  stations: 30,
  weeks: ["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26", "2026-02-02"],
  e10: { p10: [1700, 1710, null, 1690, 1720], p50: [1760, 1770, null, 1750, 1780], p90: [1840, 1850, null, 1830, 1860], eve: [1730, null, null, 1720, 1750] },
  e5: { p10: [], p50: [], p90: [], eve: [] },
  diesel: { p10: [], p50: [], p90: [], eve: [] },
};

const st = (id: string, postCode: string, lat: number, lng: number) =>
  ({ id, name: id, brand: "", street: "", houseNumber: "", postCode, place: "", lat, lng, isOpen: true, prices: { e5: null, e10: 1.7, diesel: null } }) as Station;

describe("localPoints / localStats", () => {
  it("drops weeks without data and converts to €/L", () => {
    const pts = localPoints(area, "e10");
    expect(pts.map((p) => p.date)).toEqual(["2026-01-05", "2026-01-12", "2026-01-26", "2026-02-02"]);
    expect(pts[1]).toEqual({ date: "2026-01-12", low: 1.71, median: 1.77, high: 1.85, evening: null });
  });
  it("averages medians, lows, highs and evenings", () => {
    const s = localStats(localPoints(area, "e10"), 3)!;
    expect(s.median).toBeCloseTo(1.765);
    expect(s.low).toBeCloseTo(1.705);
    expect(s.high).toBeCloseTo(1.845);
    expect(s.evening).toBeCloseTo((1.73 + 1.72 + 1.75) / 3);
    expect(s.minLow.date).toBe("2026-01-26");
    expect(s.weeks).toBe(4);
  });
  it("needs at least four weeks", () => {
    expect(localStats(localPoints(area, "e10").slice(0, 3), 3)).toBeNull();
  });
  it("ranks a price among the weekly cheap-station prices", () => {
    const pts = localPoints(area, "e10");
    expect(percentileAmongLows(pts, 1.68)).toBe(0);
    expect(percentileAmongLows(pts, 1.715)).toBe(75);
    expect(percentileAmongLows(pts, 1.8)).toBe(100);
  });
});

describe("todaySpread", () => {
  it("returns min, median, max", () => {
    expect(todaySpread([1.8, 1.7, 1.75, 1.9])).toEqual({ min: 1.7, median: 1.775, max: 1.9, count: 4 });
    expect(todaySpread([])).toBeNull();
  });
});

describe("resolveArea", () => {
  const index: LocalIndex = {
    generatedAt: "",
    latestWeek: "",
    areas: { 642: { lat: 49.87, lng: 8.65, stations: 30 }, 643: { lat: 49.9, lng: 8.55, stations: 9 }, 101: { lat: 52.52, lng: 13.4, stations: 50 } },
    aliases: { 644: "643" },
  };
  const origin = { lat: 49.87, lng: 8.65 };
  it("votes by the postcodes of the nearest stations", () => {
    const stations = [st("a", "64283", 49.871, 8.651), st("b", "64285", 49.86, 8.66), st("c", "64347", 49.88, 8.57)];
    expect(resolveArea(index, origin, stations)).toBe("642");
  });
  it("follows aliases for merged small areas", () => {
    expect(resolveArea(index, origin, [st("a", "64401", 49.871, 8.651)])).toBe("643");
  });
  it("falls back to the nearest centre, but not across the country", () => {
    expect(resolveArea(index, origin, [])).toBe("642");
    expect(resolveArea(index, { lat: 48.1, lng: 11.6 }, [])).toBeNull();
  });
});

describe("sampleLocalArea", () => {
  it("is flagged as a sample and covers about three years", () => {
    const s = sampleLocalArea(data as unknown as Benchmarks);
    expect(s.sample).toBe(true);
    expect(s.weeks.length).toBeGreaterThan(150);
    const st3 = localStats(localPoints(s, "e10"), 3)!;
    expect(st3.low).toBeLessThan(st3.median);
    expect(st3.median).toBeLessThan(st3.high);
  });
});
