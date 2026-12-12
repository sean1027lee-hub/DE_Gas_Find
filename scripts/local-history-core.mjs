// Pure aggregation core for scripts/update-local-history.mjs (no I/O, unit-tested).
//
// Input: Tankerkönig history CSVs (one file per day; each row = a station's prices
// right after a change). Output per area (first 3 digits of the postcode, "PLZ3")
// and week: the 10th/50th/90th percentile of all station prices and the median
// of evening prices (18–21 h), per fuel.
//
// Prices are weighted by how long they were valid, approximated by sampling every
// station's price in effect at each full hour (Berlin time). A station whose price
// has not changed for 30 days is treated as inactive and skipped.

export const FUELS = ["e5", "e10", "diesel"];
export const EVENING_HOURS = [18, 19, 20];
export const MIN_STATIONS_PER_AREA = 5;
export const MIN_PRICE = 800; // thousandths of a euro
export const MAX_PRICE = 3500;
const STALE_MS = 30 * 86_400_000;
const BINS = MAX_PRICE - MIN_PRICE + 1;

/** Parses one CSV line (quotes allowed, no embedded newlines). */
export function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

/** "2024-03-05 17:42:11+01" → epoch ms. */
export function parseTimestamp(s) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.\d+)?([+-]\d{2})(?::?(\d{2}))?$/.exec(s.trim());
  if (!m) return NaN;
  return Date.parse(`${m[1]}T${m[2]}${m[3]}:${m[4] ?? "00"}`);
}

/** €/L string → integer thousandths, or null when missing/implausible. */
export function toMilli(s) {
  const v = Number(s);
  if (!Number.isFinite(v)) return null;
  const milli = Math.round(v * 1000);
  return milli >= MIN_PRICE && milli <= MAX_PRICE ? milli : null;
}

const berlinParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

function berlinOffsetMs(epoch) {
  const p = Object.fromEntries(berlinParts.formatToParts(new Date(epoch)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour);
  return asUtc - Math.floor(epoch / 3_600_000) * 3_600_000;
}

/** Epoch ms of hour `h` on Berlin date `iso` (YYYY-MM-DD). */
export function berlinHourEpoch(iso, h) {
  const guess = Date.parse(`${iso}T${String(h).padStart(2, "0")}:00:00Z`);
  return guess - berlinOffsetMs(guess - berlinOffsetMs(guess));
}

export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Monday (YYYY-MM-DD) of the week containing `iso`. */
export function mondayOf(iso) {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return addDays(iso, -((day + 6) % 7));
}

export function plz3Of(postCode) {
  const s = String(postCode ?? "").trim();
  return /^\d{5}$/.test(s) ? s.slice(0, 3) : null;
}

/**
 * Reads the stations CSV and decides the areas: PLZ3 groups with fewer than
 * MIN_STATIONS_PER_AREA stations are merged into the nearest larger group.
 * Returns { stationArea: Map<uuid, area>, areas: { [area]: {lat,lng,stations} }, aliases: { [plz3]: area } }.
 */
export function buildAreas(stationLines) {
  const header = parseCsvLine(stationLines[0]).map((h) => h.trim());
  const col = (name) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`stations CSV: column "${name}" missing (have: ${header.join(",")})`);
    return i;
  };
  const [cUuid, cPlz, cLat, cLng] = [col("uuid"), col("post_code"), col("latitude"), col("longitude")];
  const groups = new Map();
  const stationPlz = new Map();
  for (let i = 1; i < stationLines.length; i++) {
    if (!stationLines[i]) continue;
    const f = parseCsvLine(stationLines[i]);
    const plz3 = plz3Of(f[cPlz]);
    const lat = Number(f[cLat]);
    const lng = Number(f[cLng]);
    if (!plz3 || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < 47 || lat > 55.2 || lng < 5.5 || lng > 15.5) continue;
    stationPlz.set(f[cUuid], plz3);
    const g = groups.get(plz3) ?? { lat: 0, lng: 0, stations: 0 };
    g.lat += lat;
    g.lng += lng;
    g.stations++;
    groups.set(plz3, g);
  }
  for (const g of groups.values()) {
    g.lat = Math.round((g.lat / g.stations) * 1e4) / 1e4;
    g.lng = Math.round((g.lng / g.stations) * 1e4) / 1e4;
  }
  const big = [...groups.entries()].filter(([, g]) => g.stations >= MIN_STATIONS_PER_AREA);
  const aliases = {};
  const areas = {};
  for (const [plz3, g] of big) areas[plz3] = { ...g };
  for (const [plz3, g] of groups) {
    if (g.stations >= MIN_STATIONS_PER_AREA) continue;
    let best = null;
    let bestD = Infinity;
    for (const [other, o] of big) {
      const d = (o.lat - g.lat) ** 2 + ((o.lng - g.lng) * Math.cos((g.lat * Math.PI) / 180)) ** 2;
      if (d < bestD) {
        bestD = d;
        best = other;
      }
    }
    if (!best) continue;
    aliases[plz3] = best;
    areas[best].stations += g.stations;
  }
  const stationArea = new Map();
  for (const [uuid, plz3] of stationPlz) {
    const area = aliases[plz3] ?? (areas[plz3] ? plz3 : null);
    if (area) stationArea.set(uuid, area);
  }
  return { stationArea, areas, aliases };
}

/** Parses a prices CSV into Map<uuid, [epoch, e5, e10, diesel][]> sorted by time. */
export function parsePrices(lines) {
  const header = parseCsvLine(lines[0]).map((h) => h.trim());
  const col = (name) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`prices CSV: column "${name}" missing (have: ${header.join(",")})`);
    return i;
  };
  const [cDate, cUuid, cE5, cE10, cDiesel] = [col("date"), col("station_uuid"), col("e5"), col("e10"), col("diesel")];
  const byStation = new Map();
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const f = lines[i].split(","); // no quoted fields in price files
    const t = parseTimestamp(f[cDate]);
    if (!Number.isFinite(t)) continue;
    const row = [t, toMilli(f[cE5]), toMilli(f[cE10]), toMilli(f[cDiesel])];
    const list = byStation.get(f[cUuid]);
    if (list) list.push(row);
    else byStation.set(f[cUuid], [row]);
  }
  for (const list of byStation.values()) list.sort((a, b) => a[0] - b[0]);
  return byStation;
}

class Histogram {
  constructor() {
    this.bins = new Uint32Array(BINS);
    this.n = 0;
  }
  add(milli) {
    this.bins[milli - MIN_PRICE]++;
    this.n++;
  }
  quantile(q) {
    if (!this.n) return null;
    const target = q * (this.n - 1);
    let cum = 0;
    for (let i = 0; i < BINS; i++) {
      cum += this.bins[i];
      if (cum > target) return i + MIN_PRICE;
    }
    return MAX_PRICE;
  }
}

/**
 * Aggregates one week. `days` = 7 parsed price maps (Mon…Sun) and `seed` = parsed
 * maps of the days before Monday (older first), used only for the price in effect
 * at Monday 00:00. Returns { [area]: { stations, e5: [p10,p50,p90,eve], … } }.
 */
export function aggregateWeek(monday, days, seed, stationArea) {
  const state = new Map(); // uuid → { t, p: [e5,e10,diesel] }
  const apply = (map) => {
    for (const [uuid, rows] of map) {
      const last = rows[rows.length - 1];
      state.set(uuid, { t: last[0], p: [last[1], last[2], last[3]] });
    }
  };
  for (const m of seed) apply(m);

  const hist = new Map(); // `${area}|${fuel}|all|eve` → Histogram
  const seen = new Map(); // area → Set(uuid)
  const h = (area, fi, kind) => {
    const k = `${area}|${fi}|${kind}`;
    let x = hist.get(k);
    if (!x) hist.set(k, (x = new Histogram()));
    return x;
  };

  for (let d = 0; d < 7; d++) {
    const iso = addDays(monday, d);
    const rows = days[d] ?? new Map();
    const hours = Array.from({ length: 24 }, (_, hr) => berlinHourEpoch(iso, hr));
    const uuids = new Set([...state.keys(), ...rows.keys()]);
    for (const uuid of uuids) {
      const area = stationArea.get(uuid);
      if (!area) continue;
      const changes = rows.get(uuid) ?? [];
      let cur = state.get(uuid) ?? null;
      let j = 0;
      for (let hr = 0; hr < 24; hr++) {
        while (j < changes.length && changes[j][0] <= hours[hr]) {
          const c = changes[j++];
          cur = { t: c[0], p: [c[1], c[2], c[3]] };
        }
        if (!cur || hours[hr] - cur.t > STALE_MS) continue;
        const evening = EVENING_HOURS.includes(hr);
        let any = false;
        for (let fi = 0; fi < 3; fi++) {
          const p = cur.p[fi];
          if (p == null) continue;
          any = true;
          h(area, fi, "all").add(p);
          if (evening) h(area, fi, "eve").add(p);
        }
        if (any) (seen.get(area) ?? seen.set(area, new Set()).get(area)).add(uuid);
      }
      while (j < changes.length) {
        const c = changes[j++];
        cur = { t: c[0], p: [c[1], c[2], c[3]] };
      }
      if (cur) state.set(uuid, cur);
    }
  }

  const out = {};
  for (const [area, set] of seen) {
    const entry = { stations: set.size };
    FUELS.forEach((fuel, fi) => {
      const all = hist.get(`${area}|${fi}|all`);
      const eve = hist.get(`${area}|${fi}|eve`);
      entry[fuel] = all && all.n >= 24 ? [all.quantile(0.1), all.quantile(0.5), all.quantile(0.9), eve?.quantile(0.5) ?? null] : null;
    });
    out[area] = entry;
  }
  return out;
}

/**
 * Turns week aggregates (oldest first) into one compact file per area:
 * { area, stations, weeks: [Mondays], e10: { p10:[], p50:[], p90:[], eve:[] }, … }.
 * Missing weeks stay null.
 */
export function buildAreaFiles(weekFiles, areas) {
  const weeks = weekFiles.map((w) => w.week);
  const files = {};
  for (const [area, meta] of Object.entries(areas)) {
    const f = { area, stations: meta.stations, weeks };
    let has = false;
    for (const fuel of FUELS) {
      const s = { p10: [], p50: [], p90: [], eve: [] };
      for (const w of weekFiles) {
        const v = w.areas[area]?.[fuel] ?? null;
        if (v) has = true;
        s.p10.push(v?.[0] ?? null);
        s.p50.push(v?.[1] ?? null);
        s.p90.push(v?.[2] ?? null);
        s.eve.push(v?.[3] ?? null);
      }
      f[fuel] = s;
    }
    if (has) files[area] = f;
  }
  return files;
}
