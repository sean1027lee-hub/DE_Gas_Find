import { describe, expect, it } from "vitest";
import { compareKorea, formatKrw, koreaFuel, koreaSeries, sampleKorea, type KoreaData } from "./korea";

const base: KoreaData = {
  generatedAt: "2026-12-12T03:37:00Z",
  date: "2026-12-12",
  prices: { gasoline: 1847.75, premium: 2288.65, diesel: 1836.33 },
  diff: { gasoline: -3.85, premium: -5.72, diesel: -3.53 },
  recent: {
    gasoline: [
      { date: "2026-12-05", price: 1852.73 },
      { date: "2026-12-11", price: 1851.6 },
    ],
    diesel: [{ date: "2026-12-11", price: 1839.86 }],
  },
  fx: { date: "2026-12-11", krwPerEur: 1434.19 },
  history: [
    { date: "2026-12-01", gasoline: 1860, diesel: 1850 },
    { date: "2026-12-05", gasoline: 1852, diesel: null },
  ],
};

describe("korea", () => {
  it("maps fuels to the closest Korean grade", () => {
    expect(koreaFuel("e10")).toBe("gasoline");
    expect(koreaFuel("e5")).toBe("gasoline");
    expect(koreaFuel("diesel")).toBe("diesel");
  });

  it("converts to €/L and compares with today and the German average", () => {
    const c = compareKorea(base, "e10", 1.75, 1.9);
    expect(c.eur).toBeCloseTo(1847.75 / 1434.19, 6);
    expect(c.diffToToday).toBeCloseTo(c.eur - 1.75, 6);
    expect(c.diffToNational).toBeCloseTo(c.eur - 1.9, 6);
    expect(compareKorea(base, "e10", null, null).diffToToday).toBeNull();
  });

  it("measures the week change from today back to 7 days earlier", () => {
    // 12-12 vs 12-05 (recent wins over history for the same date).
    expect(compareKorea(base, "e10", null, null).weekChangeKrw).toBe(Math.round(1847.75 - 1852.73));
    // Diesel's only older value (12-01) is 11 days back: too old to call it a week.
    expect(compareKorea(base, "diesel", null, null).weekChangeKrw).toBeNull();
  });

  it("builds one sorted daily series from history, the 7-day list and today", () => {
    expect(koreaSeries(base, "gasoline")).toEqual([
      { date: "2026-12-01", price: 1860 },
      { date: "2026-12-05", price: 1852.73 },
      { date: "2026-12-11", price: 1851.6 },
      { date: "2026-12-12", price: 1847.75 },
    ]);
    expect(koreaSeries(base, "diesel").map((p) => p.date)).toEqual(["2026-12-01", "2026-12-11", "2026-12-12"]);
    expect(koreaSeries(base, "gasoline", 7).map((p) => p.date)).toEqual(["2026-12-11", "2026-12-12"]);
  });

  it("formats won per language", () => {
    expect(formatKrw(1847.75, "ko")).toBe("1,848원");
    expect(formatKrw(1847.75, "de")).toBe("1.848 ₩");
    expect(formatKrw(1847.75, "en")).toBe("₩1,848");
  });

  it("labels the sample and gives it enough days for the trend", () => {
    const s = sampleKorea(new Date("2026-12-12T10:00:00Z"));
    expect(s.sample).toBe(true);
    expect(koreaSeries(s, "gasoline").length).toBeGreaterThanOrEqual(30);
    expect(compareKorea(s, "e10", null, null).weekChangeKrw).not.toBeNull();
  });
});
