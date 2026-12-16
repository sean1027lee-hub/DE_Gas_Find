import { type NextRequest } from "next/server";
import { alertSchema, subscription } from "@/lib/alerts";
import { alertKey, enabled, remove, save } from "@/lib/alertStorage";
import { mode, rateLimited } from "@/lib/server";

export async function GET() {
  return Response.json({ enabled: enabled() && mode() === "live" }, { headers: {"Cache-Control":"no-store"} });
}
async function change(req: NextRequest) {
  const limited = rateLimited(req);
  if (limited) return limited;
  if (req.headers.get("origin") !== req.nextUrl.origin || !req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null,{status:403});
  const body = await req.json().catch(() => null);
  try {
    if (req.method === "DELETE") {
      const sub = subscription.safeParse(body);
      if (!sub.success) return new Response(null,{status:400});
      await remove(alertKey(sub.data));
    } else {
      if (!enabled() || mode() !== "live") return new Response(null,{status:503});
      const result = alertSchema.safeParse(body);
      if (!result.success) return new Response(null,{status:400});
      if (!await save({...result.data,below:false})) return new Response(null,{status:429});
    }
    return new Response(null,{status:204});
  } catch { return new Response(null,{status:503}); }
}
export { change as POST, change as DELETE };
