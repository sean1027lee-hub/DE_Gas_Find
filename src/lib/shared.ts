import { UpstreamError } from "./tankerkoenig";
import type { StationsResponse } from "./types";

export function sharedEnabled() {
  return !!(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_REDIS_REST_TOKEN);
}

export async function redis<T>(...args: (string | number)[]): Promise<T> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url?.startsWith("https://") || !token) throw Error("Shared storage unavailable");
  const res = await fetch(url, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(2500),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw Error("Shared storage unavailable");
  const body = await res.json();
  if (body.error || !("result" in body)) throw Error("Shared command failed");
  return body.result;
}

export async function reserveCall() {
  const count = await redis<number>("EVAL",
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n",
    1,"tp:budget");
  if (count > 120) throw new UpstreamError("Shared quota", 429);
}

export async function sharedList(key: string, load: () => Promise<StationsResponse>) {
  const id = "tp:area:" + key;
  for (let attempt = 0; attempt < 5; attempt++) {
    const hit = await redis<string | null>("GET", id);
    if (hit) return JSON.parse(hit) as StationsResponse;
    if (!attempt && await redis("SET","tp:radius",id,"NX","EX",60)) {
      const result = await load();
      await redis("SET",id,JSON.stringify(result),"EX",300);
      return result;
    }
    if (attempt === 4 || await redis("GET","tp:radius") !== id) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new UpstreamError("Shared radius cooldown",429);
}
