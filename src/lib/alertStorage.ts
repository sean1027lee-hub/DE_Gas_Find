import "server-only";
import { createHash } from "node:crypto";
import { redis } from "./shared";
import type { Alert } from "./alerts";

export const index = "tp:alerts";
export const expiry = 30 * 86400;
export function enabled() {
  return !!(process.env.UPSTASH_REDIS_REST_TOKEN && process.env.UPSTASH_REDIS_REST_URL &&
    process.env.NEXT_PUBLIC_VAPID_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT &&
    process.env.PRICE_ALERTS === "enabled" && process.env.NEXT_PUBLIC_PRIVACY_URL?.startsWith("https://"));
}
export function alertKey(sub: Alert["sub"]) {
  return "tp:push:" + createHash("sha256").update(sub.endpoint + "|" + sub.keys.auth).digest("hex");
}
export function save(a: Alert) {
  return redis<number>("EVAL",`
    redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',ARGV[1])
    if redis.call('ZCARD',KEYS[1])>=50 and not redis.call('ZSCORE',KEYS[1],KEYS[2]) then return 0 end
    redis.call('SET',KEYS[2],ARGV[3],'EX',ARGV[2])
    redis.call('ZADD',KEYS[1],ARGV[1]+ARGV[2],KEYS[2])
    return 1`,2,index,alertKey(a.sub),Math.floor(Date.now()/1000),expiry,JSON.stringify(a));
}
export function remove(key: string) {
  return redis("EVAL","redis.call('DEL',KEYS[2]); return redis.call('ZREM',KEYS[1],KEYS[2])",2,index,key);
}
