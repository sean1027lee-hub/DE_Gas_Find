// Configuration preflight only. Never print environment values.
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
for (const name of [".env.production.local",".env.local",".env.production",".env"]) {
  if (existsSync(name)) loadEnvFile(name);
}
const env = process.env;
const missing = [];
function requireValue(name,pattern=/\S/) {
  if (!pattern.test(env[name]?.trim() || "")) missing.push(name);
}
const https = /^https:\/\/[^/\s]+/;
requireValue("TANKERKOENIG_API_KEY");
if (env.TANKERKOENIG_MODE?.trim().toLowerCase()==="mock" || env.TANKERKOENIG_MOCK==="1") missing.push("TANKERKOENIG_MODE (mock)");
requireValue("NEXT_PUBLIC_CONTACT");
requireValue("NEXT_PUBLIC_PRIVACY_URL",https);
requireValue("NEXT_PUBLIC_IMPRESSUM_URL",https);
requireValue("UPSTASH_REDIS_REST_URL",https);
requireValue("UPSTASH_REDIS_REST_TOKEN");
if (env.PRICE_ALERTS==="enabled") {
  requireValue("NEXT_PUBLIC_VAPID_KEY",/^[\w-]{87}$/);
  requireValue("VAPID_PRIVATE_KEY",/^[\w-]{43}$/);
  requireValue("VAPID_SUBJECT",/^(mailto:|https:\/\/)\S+/);
} else console.log("Optional Web Push disabled");
if (env.NEXT_PUBLIC_OSRM_URL) requireValue("NEXT_PUBLIC_OSRM_URL",https);
else console.log("Optional OSRM disabled");
if (missing.length) {
  console.error("Review before public release:",missing.join(", "));
  process.exitCode = 1;
} else console.log("Configuration present. Verify services, legal content and real devices separately.");
