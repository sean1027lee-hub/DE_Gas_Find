import { describe, expect, it } from "vitest";
import { closingMinutes, matchesStation } from "./discovery";
import { routeDistance, viaUrl } from "./trip";
import type { Station, StationDetail } from "./types";

const station: Station = {
  id: "sample", brand: "TotalEnergies", name: "TotalEnergies Darmstadt",
  street: "Heidelberger Str.", houseNumber: "55", postCode: "64285", place: "Darmstadt",
  lat: 49.86, lng: 8.65, isOpen: true, prices: {e10: null, e5: 1.8, diesel: 1.9}
};

describe("station discovery", () => {
  it.each(["Heidelberger Straße 55", "HEIDELBERGER STRASSE", "Total 64285", "55 Darmstadt", "Heidelberger Str. 55"])("finds %s", query => {
    expect(matchesStation(station,query)).toBe(true);
  });
  it("distinguishes stations with the same name", () => {
    expect(matchesStation({...station,street:"Siemensstr.",houseNumber:"2"}, "Heidelberger 55")).toBe(false);
  });
  it("measures distance to segments, including the endpoints", () => {
    expect(routeDistance(station,[[8.6,49.86],[8.7,49.86]])).toBeCloseTo(0);
    expect(routeDistance(station,[[8.6,49.87],[8.7,49.87]])).toBeCloseTo(1.11,2);
    expect(routeDistance(station,[[8.7,49.86],[8.7,49.86]])).toBeGreaterThan(3);
  });
  it("retains origin, fuel stop and destination in order", () => {
    const params = new URL(viaUrl({lat:49,lng:8},station,{lat:50,lng:9})).searchParams;
    expect(["origin","waypoints","destination"].map(k=>params.get(k))).toEqual(["49,8","49.86,8.65","50,9"]);
  });
  it("uses Berlin time and avoids uncertain closing estimates", () => {
    const hours: StationDetail = {id:"x",isOpen:true,wholeDay:false,overrides:[],openingTimes:[{text:"Mo-Fr",start:"06:00:00",end:"22:00:00"}]};
    const now = new Date("2026-07-06T19:30:00Z");
    expect(closingMinutes(hours,now)).toBe(30);
    expect(closingMinutes({...hours,overrides:["Feiertag"]},now)).toBeNull();
    expect(closingMinutes({...hours,wholeDay:true},now)).toBeNull();
    expect(closingMinutes(hours,new Date("2026-07-05T19:30:00Z"))).toBeNull();
  });
});
