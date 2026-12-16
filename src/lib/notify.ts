import "server-only";
import * as webpush from "web-push";
import { after } from "next/server";
import { transition, type Alert } from "./alerts";
import { enabled, index, remove } from "./alertStorage";
import { redis } from "./shared";
import { FUEL_LABELS, type PriceUpdate } from "./types";

function replace(key:string, before:string, next:string) {
  return redis("EVAL","if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('SET',KEYS[1],ARGV[2],'KEEPTTL') end return 0",
    1,key,before,next);
}

// Only use fresh user-requested observations. Never initiate a provider query here.
export function notify(prices: Record<string,PriceUpdate>) {
  if (!enabled()) return;
  after(async () => {
    try {
      const now = Math.floor(Date.now()/1000);
      await redis("ZREMRANGEBYSCORE",index,"-inf",now);
      const keys = await redis<string[]>("ZRANGE",index,0,49);
      if (!keys.length) return;
      const rows = await redis<(string|null)[]>("MGET",...keys);
      await Promise.all(rows.map(async (row,j) => {
        if (!row) return;
        const a = JSON.parse(row) as Alert;
        const change = transition(a, prices[a.station]);
        if (!change) return;
        const next = JSON.stringify({...a,below:change.below});
        if (!await replace(keys[j],row,next) || !change.below) return;
        try {
          await webpush.sendNotification(a.sub, JSON.stringify({
            body: FUEL_LABELS[a.fuel] + " · " + change.price.toFixed(3).replace(".",",") + " €/L",
          }), { TTL:300, timeout:5000, vapidDetails:{
            subject:process.env.VAPID_SUBJECT!, publicKey:process.env.NEXT_PUBLIC_VAPID_KEY!,
            privateKey:process.env.VAPID_PRIVATE_KEY!,
          } });
        } catch (e) {
          if (e instanceof webpush.WebPushError && [404,410].includes(e.statusCode)) await remove(keys[j]);
          else await replace(keys[j],next,row);
        }
      }));
    } catch { console.warn("Price alert processing unavailable"); }
  });
}
