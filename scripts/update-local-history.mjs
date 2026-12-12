// Builds public/local-history/*.json (weekly local price ranges per postcode area,
// last 3 years) from Tankerkönig's historical price data (MTS-K). Runs in GitHub
// Actions; needs access to the tankerkoenig-data repository on Azure DevOps.
//
//   TANKERKOENIG_DATA_USER / TANKERKOENIG_DATA_TOKEN   credentials for that repository
//   TANKERKOENIG_DATA_REPO   optional, default https://dev.azure.com/tankerkoenig/tankerkoenig-data/_apis/git/repositories/tankerkoenig-data
//
//   node scripts/update-local-history.mjs [--max-weeks 20]
//   node scripts/update-local-history.mjs --local <dir>   read CSVs from a local checkout instead
//
// Work is incremental: every finished week is stored in data/local-history/weeks/
// (committed), so a run only fetches weeks that are still missing. The first
// backfill therefore takes several runs (156 weeks ÷ --max-weeks).
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  addDays,
  aggregateWeek,
  buildAreaFiles,
  buildAreas,
  mondayOf,
  parsePrices,
} from "./local-history-core.mjs";

const WEEKS_DIR = "data/local-history/weeks";
const OUT_DIR = "public/local-history";
const HISTORY_WEEKS = 156;
const SEED_DAYS = 3;

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const maxWeeks = Number(arg("--max-weeks") ?? 20);
const localDir = arg("--local");

const REPO =
  process.env.TANKERKOENIG_DATA_REPO ??
  "https://dev.azure.com/tankerkoenig/tankerkoenig-data/_apis/git/repositories/tankerkoenig-data";
const auth =
  process.env.TANKERKOENIG_DATA_TOKEN &&
  "Basic " + Buffer.from(`${process.env.TANKERKOENIG_DATA_USER ?? ""}:${process.env.TANKERKOENIG_DATA_TOKEN}`).toString("base64");

if (!localDir && !auth) {
  console.log("TANKERKOENIG_DATA_TOKEN not set — skipping local history update.");
  process.exit(0);
}

const dayPath = (kind, iso) => `${kind}/${iso.slice(0, 4)}/${iso.slice(5, 7)}/${iso}-${kind}.csv`;

/** Returns the file's lines, or null when it does not exist. */
async function readLines(rel) {
  if (localDir) {
    const p = path.join(localDir, rel);
    return existsSync(p) ? readFileSync(p, "utf8").split(/\r?\n/) : null;
  }
  const url = `${REPO}/items?path=${encodeURIComponent("/" + rel)}&download=true&api-version=7.0`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { Authorization: auth, "User-Agent": "Tankpreis-PWA data updater" }, redirect: "manual" });
      if (res.status === 404) return null;
      if (res.status >= 300 && res.status < 400) throw new Error("redirected to sign-in — check TANKERKOENIG_DATA_USER/TOKEN");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.text()).split(/\r?\n/);
    } catch (e) {
      if (String(e.message).includes("sign-in")) throw e;
      console.warn(`${rel}: attempt ${attempt} failed: ${e.message}`);
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
    }
  }
  throw new Error(`download failed: ${rel}`);
}

/** Latest stations file within the last 10 days. */
async function latestStations(today) {
  for (let i = 0; i < 10; i++) {
    const iso = addDays(today, -i);
    const lines = await readLines(dayPath("stations", iso));
    if (lines) return { iso, lines };
  }
  throw new Error("no stations file in the last 10 days");
}

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const stations = await latestStations(today);
  const { stationArea, areas, aliases } = buildAreas(stations.lines);
  console.log(`stations ${stations.iso}: ${stationArea.size} stations in ${Object.keys(areas).length} areas`);

  // Last complete week ends on the Sunday before the stations file's date.
  const lastMonday = addDays(mondayOf(stations.iso), -7);
  const wanted = Array.from({ length: HISTORY_WEEKS }, (_, i) => addDays(lastMonday, -7 * (HISTORY_WEEKS - 1 - i)));
  mkdirSync(WEEKS_DIR, { recursive: true });
  const have = new Set(readdirSync(WEEKS_DIR).map((f) => f.replace(/\.json$/, "")));
  const missing = wanted.filter((w) => !have.has(w)).reverse().slice(0, maxWeeks); // newest first

  for (const monday of missing) {
    const seed = [];
    for (let i = SEED_DAYS; i >= 1; i--) {
      const lines = await readLines(dayPath("prices", addDays(monday, -i)));
      if (lines) seed.push(parsePrices(lines));
    }
    const days = [];
    let found = 0;
    for (let d = 0; d < 7; d++) {
      const lines = await readLines(dayPath("prices", addDays(monday, d)));
      if (lines) found++;
      days.push(lines ? parsePrices(lines) : new Map());
    }
    if (found < 5) {
      console.warn(`week ${monday}: only ${found} day files — skipped`);
      continue;
    }
    const result = aggregateWeek(monday, days, seed, stationArea);
    writeFileSync(path.join(WEEKS_DIR, `${monday}.json`), JSON.stringify({ week: monday, days: found, areas: result }));
    console.log(`week ${monday}: ${Object.keys(result).length} areas`);
  }

  // Rebuild the per-area files from all stored weeks in the window.
  const weekFiles = wanted
    .filter((w) => existsSync(path.join(WEEKS_DIR, `${w}.json`)))
    .map((w) => JSON.parse(readFileSync(path.join(WEEKS_DIR, `${w}.json`), "utf8")));
  for (const f of readdirSync(WEEKS_DIR)) {
    if (f.replace(/\.json$/, "") < wanted[0]) rmSync(path.join(WEEKS_DIR, f)); // fell out of the window
  }
  if (weekFiles.length === 0) throw new Error("no week aggregates");
  const files = buildAreaFiles(weekFiles, areas);
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  for (const [area, f] of Object.entries(files)) writeFileSync(path.join(OUT_DIR, `${area}.json`), JSON.stringify(f));
  const index = {
    source: {
      name: "Tankerkönig historical prices (MTS-K)",
      url: "https://tankerkoenig.de",
      note: "Weekly price ranges per postcode area (first 3 digits). Hourly samples of every station's price, incl. taxes.",
    },
    generatedAt: new Date().toISOString(),
    firstWeek: weekFiles[0].week,
    latestWeek: weekFiles.at(-1).week,
    weeks: weekFiles.length,
    areas: Object.fromEntries(Object.keys(files).map((a) => [a, areas[a]])),
    aliases,
  };
  writeFileSync(path.join(OUT_DIR, "index.json"), JSON.stringify(index));
  console.log(`wrote ${Object.keys(files).length} area files, ${weekFiles.length} weeks (${index.firstWeek} … ${index.latestWeek})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
