// Builds public/data/korea.json: South Korea's national average fuel prices
// (Opinet, Korea National Oil Corporation) and the ECB KRW reference rate, for
// the "compare with Korea" card. Runs daily in GitHub Actions.
//
//   OPINET_API_KEY   free key from https://www.opinet.co.kr (Open API)
//
// Without the key the script exits without changes, and the app hides the card.
// Daily values are kept in `history` (up to 2 years) so a trend can be shown later.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { ageDays, mergeHistory, parseAvgAll, parseEcb, parseRecent } from "./korea-core.mjs";

const OUT = "public/data/korea.json";
const OPINET = "https://www.opinet.co.kr/api";
const ECB = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
const KEY = process.env.OPINET_API_KEY;

if (!KEY) {
  console.log("OPINET_API_KEY not set — skipping Korea update.");
  process.exit(0);
}

async function get(url, label) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Tankpreis-PWA data updater" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      console.warn(`${label}: attempt ${attempt} failed: ${e.message}`);
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
    }
  }
  throw new Error(`${label}: download failed`);
}

const opinet = async (api, params = "") => {
  const text = await get(`${OPINET}/${api}.do?out=json&code=${encodeURIComponent(KEY)}${params}`, api);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${api}: not JSON (check OPINET_API_KEY): ${text.slice(0, 120)}`);
  }
};

const now = await parseAvgAll(await opinet("avgAllPrice"));
const today = new Date().toISOString().slice(0, 10);
if (ageDays(now.date, today) > 7) throw new Error(`Opinet data is ${ageDays(now.date, today)} days old (${now.date})`);
const recent = {
  gasoline: parseRecent(await opinet("avgRecentPrice", "&prodcd=B027")),
  diesel: parseRecent(await opinet("avgRecentPrice", "&prodcd=D047")),
};
const fx = parseEcb(await get(ECB, "ECB"));
if (ageDays(fx.date, today) > 7) throw new Error(`ECB rate is ${ageDays(fx.date, today)} days old (${fx.date})`);

const previous = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
const dates = new Set([...recent.gasoline, ...recent.diesel].map((p) => p.date));
const points = [...dates].map((date) => ({
  date,
  gasoline: recent.gasoline.find((p) => p.date === date)?.price ?? null,
  diesel: recent.diesel.find((p) => p.date === date)?.price ?? null,
}));
points.push({ date: now.date, gasoline: now.gasoline, diesel: now.diesel, premium: now.premium, krwPerEur: fx.krwPerEur });

const data = {
  source: {
    prices: { name: "Opinet", publisher: "Korea National Oil Corporation (KNOC)", url: "https://www.opinet.co.kr" },
    fx: { name: "Euro foreign exchange reference rates", publisher: "European Central Bank", url: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html" },
    note: "National average retail prices incl. taxes, KRW per litre. Regular gasoline (B027), premium gasoline (B034), diesel (D047).",
  },
  generatedAt: new Date().toISOString(),
  date: now.date,
  prices: { gasoline: now.gasoline, premium: now.premium, diesel: now.diesel },
  diff: now.diff,
  recent,
  fx,
  history: mergeHistory(previous?.history, points),
};

mkdirSync("public/data", { recursive: true });
writeFileSync(OUT, JSON.stringify(data) + "\n");
console.log(`Korea ${data.date}: gasoline ${now.gasoline} ₩, diesel ${now.diesel} ₩; 1 € = ${fx.krwPerEur} ₩ (${fx.date}); history ${data.history.length} days`);
