import type { Station, StationDetail } from "./types";

function normalized(text: string) {
  return text.toLowerCase().replaceAll("ß", "ss").normalize("NFD")
    .replace(/\p{M}/gu, "").replace(/strasse\b/g, "str").replace(/[^a-z0-9]/g, "");
}

export function matchesStation(s: Station, query: string) {
  const full = normalized([s.brand, s.name, s.street, s.houseNumber, s.postCode, s.place].join(" "));
  return query.trim().split(/\s+/).every(token => full.includes(normalized(token)));
}

// Only report an estimate when a regular German schedule is unambiguous today.
export function closingMinutes(detail: StationDetail, now: Date): number | null {
  if (!detail.isOpen || detail.wholeDay || detail.overrides.length) return null;
  const parts = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const part = (type: string) => parts.find(x => x.type === type)?.value ?? "";
  const days = ["mo", "di", "mi", "do", "fr", "sa", "so"];
  const day = days.indexOf(part("weekday").slice(0, 2).toLowerCase());
  const minute = Number(part("hour")) * 60 + Number(part("minute"));
  const ends = new Set<number>();
  for (const row of detail.openingTimes) {
    const [start, end] = [row.start, row.end].map(time => Number(time.slice(0, 2))*60 + Number(time.slice(3, 5)));
    if (minute < start || minute >= end || end <= start) continue;
    const valid = row.text.toLowerCase().split(/[,;]/).some(group => {
      const [a, b = a] = group.split(/[-–]/).map(d => days.indexOf(d.trim().slice(0, 2)));
      return a >= 0 && b >= a && day >= a && day <= b;
    });
    if (valid) ends.add(end);
  }
  return ends.size === 1 ? [...ends][0] - minute : null;
}
