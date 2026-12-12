import { describe, expect, it } from "vitest";
import { ageDays, mergeHistory, parseAvgAll, parseEcb, parseRecent } from "./korea-core.mjs";

describe("parseAvgAll", () => {
  it("reads gasoline, premium and diesel (strings or numbers)", () => {
    const json = {
      RESULT: {
        OIL: [
          { TRADE_DT: "20261211", PRODCD: "B027", PRODNM: "보통휘발유", PRICE: "1725.43", DIFF: "-2.10" },
          { TRADE_DT: "20261211", PRODCD: "B034", PRODNM: "고급휘발유", PRICE: 1980.1, DIFF: "+0.50" },
          { TRADE_DT: "20261211", PRODCD: "D047", PRODNM: "자동차용경유", PRICE: "1,601.02", DIFF: "0.00" },
          { TRADE_DT: "20261211", PRODCD: "K015", PRODNM: "자동차용부탄", PRICE: "1050.00", DIFF: "0.00" },
        ],
      },
    };
    expect(parseAvgAll(json)).toEqual({
      date: "2026-12-11",
      gasoline: 1725.43,
      premium: 1980.1,
      diesel: 1601.02,
      diff: { gasoline: -2.1, premium: 0.5, diesel: 0 },
    });
  });
  it("fails loudly on errors and implausible values", () => {
    expect(() => parseAvgAll({ RESULT: { OIL: [] } })).toThrow(/missing/);
    expect(() => parseAvgAll({ error: "invalid key" })).toThrow(/RESULT.OIL/);
    expect(() =>
      parseAvgAll({ RESULT: { OIL: [{ TRADE_DT: "20261211", PRODCD: "B027", PRICE: "17.25" }, { TRADE_DT: "20261211", PRODCD: "D047", PRICE: "1600" }] } }),
    ).toThrow(/missing/);
  });
});

describe("parseRecent", () => {
  it("sorts by date and drops bad rows", () => {
    const json = { RESULT: { OIL: [{ DATE: "20261211", PRODCD: "B027", PRICE: "1725" }, { DATE: "20261205", PRODCD: "B027", PRICE: "1740.5" }, { DATE: "x", PRICE: "1" }] } };
    expect(parseRecent(json)).toEqual([
      { date: "2026-12-05", price: 1740.5 },
      { date: "2026-12-11", price: 1725 },
    ]);
  });
});

describe("parseEcb", () => {
  it("reads the KRW rate and date", () => {
    const xml = `<gesmes:Envelope><Cube><Cube time='2026-12-11'><Cube currency='USD' rate='1.0812'/><Cube currency='KRW' rate='1478.23'/></Cube></Cube></gesmes:Envelope>`;
    expect(parseEcb(xml)).toEqual({ date: "2026-12-11", krwPerEur: 1478.23 });
    expect(() => parseEcb("<Cube time='2026-12-11'></Cube>")).toThrow(/KRW/);
  });
});

describe("mergeHistory", () => {
  it("keeps one entry per date, newest values win, capped", () => {
    const h = mergeHistory([{ date: "2026-12-01", gasoline: 1700 }, { date: "2026-12-02", gasoline: 1710 }], [
      { date: "2026-12-02", gasoline: 1712, krwPerEur: 1480 },
      { date: "2026-12-03", gasoline: 1715 },
    ], 2);
    expect(h).toEqual([
      { date: "2026-12-02", gasoline: 1712, krwPerEur: 1480 },
      { date: "2026-12-03", gasoline: 1715 },
    ]);
    expect(ageDays("2026-12-01", "2026-12-11")).toBe(10);
  });
});
