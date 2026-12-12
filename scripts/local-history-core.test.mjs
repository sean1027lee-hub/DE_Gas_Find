import { describe, expect, it } from "vitest";
import {
  aggregateWeek,
  berlinHourEpoch,
  buildAreaFiles,
  buildAreas,
  mondayOf,
  parseCsvLine,
  parsePrices,
  parseTimestamp,
  toMilli,
} from "./local-history-core.mjs";

const STATIONS_HEADER = "uuid,name,brand,street,house_number,post_code,city,latitude,longitude,first_active,openingtimes_json";
const PRICES_HEADER = "date,station_uuid,diesel,e5,e10,dieselchange,e5change,e10change";

function station(uuid, plz, lat, lng) {
  return `${uuid},"Station, ${uuid}",ARAL,Str,1,${plz},Ort,${lat},${lng},1970-01-01 01:00:00+01,"{""a"":1}"`;
}

describe("parsing", () => {
  it("parses quoted CSV fields", () => {
    expect(parseCsvLine('a,"b, c","d ""e"""')).toEqual(["a", "b, c", 'd "e"']);
  });
  it("parses timestamps with offsets", () => {
    expect(parseTimestamp("2024-03-05 17:42:11+01")).toBe(Date.parse("2024-03-05T16:42:11Z"));
    expect(parseTimestamp("2024-07-05 17:42:11+02")).toBe(Date.parse("2024-07-05T15:42:11Z"));
  });
  it("rejects missing and implausible prices", () => {
    expect(toMilli("1.759")).toBe(1759);
    expect(toMilli("0.000")).toBeNull();
    expect(toMilli("-0.001")).toBeNull();
    expect(toMilli("9.999")).toBeNull();
  });
  it("finds Berlin hours across DST", () => {
    expect(berlinHourEpoch("2024-01-15", 18)).toBe(Date.parse("2024-01-15T17:00:00Z"));
    expect(berlinHourEpoch("2024-07-15", 18)).toBe(Date.parse("2024-07-15T16:00:00Z"));
    expect(mondayOf("2024-07-21")).toBe("2024-07-15");
    expect(mondayOf("2024-07-15")).toBe("2024-07-15");
  });
});

describe("areas", () => {
  it("merges small postcode groups into the nearest large one", () => {
    const lines = [STATIONS_HEADER];
    for (let i = 0; i < 5; i++) lines.push(station(`a${i}`, `6428${i}`, 49.87, 8.65));
    for (let i = 0; i < 6; i++) lines.push(station(`b${i}`, `1011${i}`, 52.52, 13.4));
    lines.push(station("c0", "64390", 49.9, 8.7)); // lone station near Darmstadt
    lines.push(station("bad", "ABCDE", 49.9, 8.7));
    const { stationArea, areas, aliases } = buildAreas(lines);
    expect(Object.keys(areas).sort()).toEqual(["101", "642"]);
    expect(aliases).toEqual({ 643: "642" });
    expect(areas["642"].stations).toBe(6);
    expect(stationArea.get("c0")).toBe("642");
    expect(stationArea.has("bad")).toBe(false);
  });
});

describe("aggregateWeek", () => {
  const stationArea = new Map([
    ["s1", "642"],
    ["s2", "642"],
  ]);
  const monday = "2024-01-15";

  it("weights prices by how long they were valid and carries the seed state", () => {
    // s1: 1,800 all week (seeded from Sunday). s2: 1,700, drops to 1,600 at 18:00 every day.
    const seed = parsePrices([PRICES_HEADER, `2024-01-14 22:00:00+01,s1,1.900,1.800,1.750,1,1,1`, `2024-01-14 22:00:00+01,s2,1.800,1.700,1.650,1,1,1`]);
    const days = [];
    for (let d = 0; d < 7; d++) {
      const iso = `2024-01-${15 + d}`;
      days.push(
        parsePrices([
          PRICES_HEADER,
          `${iso} 00:30:00+01,s2,1.800,1.700,1.650,0,0,0`,
          `${iso} 17:30:00+01,s2,1.700,1.600,1.550,1,1,1`,
        ]),
      );
    }
    const out = aggregateWeek(monday, days, [seed], stationArea);
    expect(out["642"].stations).toBe(2);
    const [p10, p50, p90, eve] = out["642"].e5;
    // s2 is 1,600 from 18:00 to 00:30 → 6 of its 24 hourly samples per day.
    expect(p10).toBe(1600);
    expect(p50).toBe(1700);
    expect(p90).toBe(1800);
    // Evening (18–20 h): s1 1,800 + s2 1,600 → median of [1600×3, 1800×3] per day.
    expect([1600, 1800]).toContain(eve);
    expect(out["642"].diesel[1]).toBe(1800);
  });

  it("skips stations whose price is older than 30 days", () => {
    const seed = parsePrices([PRICES_HEADER, `2023-11-01 10:00:00+01,s1,1.900,1.800,1.750,1,1,1`]);
    const out = aggregateWeek(monday, Array(7).fill(new Map()), [seed], stationArea);
    expect(out["642"]).toBeUndefined();
  });
});

describe("buildAreaFiles", () => {
  it("lines weeks up and keeps gaps as null", () => {
    const files = buildAreaFiles(
      [
        { week: "2024-01-08", areas: { 642: { stations: 2, e10: [1600, 1650, 1700, 1620], e5: null, diesel: null } } },
        { week: "2024-01-15", areas: {} },
      ],
      { 642: { lat: 49.87, lng: 8.65, stations: 6 }, 101: { lat: 52.5, lng: 13.4, stations: 6 } },
    );
    expect(Object.keys(files)).toEqual(["642"]);
    expect(files["642"].weeks).toEqual(["2024-01-08", "2024-01-15"]);
    expect(files["642"].e10.p50).toEqual([1650, null]);
    expect(files["642"].e5.p50).toEqual([null, null]);
  });
});
