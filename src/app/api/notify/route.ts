import webpush from "web-push";
import { type NextRequest } from "next/server";
import { transition, type Alert } from "@/lib/alerts";
import { enabled, index, remove } from "@/lib/alertStorage";
import { redis } from "@/lib/shared";
import { backend } from "@/lib/server";
import { fetchPrices } from "@/lib/tankerkoenig";
import { FUEL_LABELS } from "@/lib/types";

export async function GET(req: NextRequest) {
  if (!enabled() || req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET)
    return new Response(null,{status:403});
  const b = backend(req);
  if (b?.mode !== "live") return new Response(null,{status:503});
  try {
    if (!await redis("SET","tp:notify-lock",1,"NX","EX",300)) return new Response(null,{status:429});
    const now = Math.floor(Date.now()/1000);
    await redis("ZREMRANGEBYSCORE",index,"-inf",now);
    const keys = await redis<string[]>("ZRANGE",index,0,49);
    const rows = keys.length ? await redis<(string|null)[]>("MGET",...keys) : [];
    const alerts = rows.map(row => row ? JSON.parse(row) as Alert : null);
    const ids = [...new Set(alerts.flatMap(a => a ? [a.station] : []))];
    let sent = 0;
    for (let i=0; i<ids.length; i+=10) {
      const prices = await fetchPrices(ids.slice(i,i+10), b.transport);
      await Promise.all(alerts.map(async (a,j) => {
        if (!a) return;
        const change = transition(a, prices[a.station]);
        if (!change || await redis("GET",keys[j]) !== rows[j]) return;
        if (change.below) {
          try {
            await webpush.sendNotification(a.sub, JSON.stringify({
              body: FUEL_LABELS[a.fuel] + " · " + change.price.toFixed(3).replace(".",",") + " €/L",
            }), { TTL:300, timeout:5000, vapidDetails:{
              subject:process.env.VAPID_SUBJECT!, publicKey:process.env.NEXT_PUBLIC_VAPID_KEY!,
              privateKey:process.env.VAPID_PRIVATE_KEY!,
            } });
            sent++;
          } catch (e) {
            if (e instanceof webpush.WebPushError && [404,410].includes(e.statusCode)) await remove(keys[j]);
            return;
          }
        }
        await redis("EVAL","if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('SET',KEYS[1],ARGV[2],'KEEPTTL') end return 0",
          1,keys[j],rows[j]!,JSON.stringify({...a,below:change.below}));
      }));
    }
    return Response.json({sent},{headers:{"Cache-Control":"no-store"}});
  } catch { return new Response(null,{status:503}); }
}
