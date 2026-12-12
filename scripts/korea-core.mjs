// Pure parsing for scripts/update-korea.mjs (no I/O, unit-tested).
//
// Opinet (Korea National Oil Corporation) Open API, JSON output:
//   avgAllPrice.do    → { RESULT: { OIL: [{ TRADE_DT: "YYYYMMDD", PRODCD, PRODNM, PRICE, DIFF }] } }
//   avgRecentPrice.do → { RESULT: { OIL: [{ DATE: "YYYYMMDD", PRODCD, PRICE }] } }
// PRICE is KRW per litre (string or number). Product codes: B027 regular
// gasoline, B034 premium gasoline, D047 diesel.
//
// ECB euro foreign exchange reference rates (eurofxref-daily.xml):
//   <Cube time="YYYY-MM-DD"><Cube currency="KRW" rate="1478.23"/>…

export const PRODUCTS = { B027: "gasoline", B034: "premium", D047: "diesel" };
/** Plausible retail range in KRW/L; anything outside is treated as a data error. */
const MIN_KRW = 800;
const MAX_KRW = 4000;

const isoDate = (s) => {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(s ?? "").trim());
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

const krw = (v) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n >= MIN_KRW && n <= MAX_KRW ? Math.round(n * 100) / 100 : null;
};

function oilList(json, api) {
  const list = json?.RESULT?.OIL;
  if (!Array.isArray(list)) throw new Error(`${api}: unexpected response (no RESULT.OIL): ${JSON.stringify(json).slice(0, 200)}`);
  return list;
}

/** Current national averages: { date, gasoline, premium, diesel, diff: {...} }. */
export function parseAvgAll(json) {
  const out = { date: null, gasoline: null, premium: null, diesel: null, diff: { gasoline: null, premium: null, diesel: null } };
  for (const row of oilList(json, "avgAllPrice")) {
    const key = PRODUCTS[String(row.PRODCD ?? "").trim()];
    if (!key) continue;
    out[key] = krw(row.PRICE);
    const d = Number(String(row.DIFF ?? "").replace(/[,\s+]/g, ""));
    out.diff[key] = Number.isFinite(d) ? Math.round(d * 100) / 100 : null;
    out.date ??= isoDate(row.TRADE_DT);
  }
  if (out.gasoline === null || out.diesel === null) throw new Error("avgAllPrice: gasoline or diesel price missing");
  if (!out.date) throw new Error("avgAllPrice: TRADE_DT missing");
  return out;
}

/** Last 7 days for one product: [{ date, price }] oldest first. */
export function parseRecent(json) {
  return oilList(json, "avgRecentPrice")
    .map((r) => ({ date: isoDate(r.DATE), price: krw(r.PRICE) }))
    .filter((r) => r.date && r.price !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** KRW per EUR from the ECB daily XML: { date, krwPerEur }. */
export function parseEcb(xml) {
  const date = /<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1] ?? null;
  const rate = Number(/<Cube\s+currency=['"]KRW['"]\s+rate=['"]([\d.]+)['"]/.exec(xml)?.[1]);
  if (!date || !Number.isFinite(rate) || rate < 500 || rate > 3000) throw new Error("ECB: KRW rate missing or implausible");
  return { date, krwPerEur: rate };
}

/**
 * Merges daily points into the stored history (oldest first, one per date,
 * newer values win), keeping the last `keepDays` entries.
 */
export function mergeHistory(history, points, keepDays = 730) {
  const byDate = new Map((history ?? []).map((p) => [p.date, p]));
  for (const p of points) byDate.set(p.date, { ...(byDate.get(p.date) ?? {}), ...p });
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-keepDays);
}

/** Days between two ISO dates. */
export function ageDays(fromIso, toIso) {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}
