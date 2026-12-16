import { z } from "zod";
import type { PriceUpdate } from "./types";

export const subscription = z.object({
  endpoint: z.string().max(2048).url().refine(value =>
    /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)\/[a-zA-Z0-9_:/%.=-]+$/.test(value)),
  keys: z.object({
    auth: z.string().regex(/^[\w-]{22}$/),
    p256dh: z.string().regex(/^[\w-]{87}$/),
  }),
});
export const alertSchema = z.object({
  sub: subscription, station: z.string().uuid(), fuel: z.enum(["e10","e5","diesel"]),
  target: z.number().positive().lt(10),
});
export type Alert = z.infer<typeof alertSchema> & { below: boolean };
export function transition(a: Alert, update?: PriceUpdate) {
  const price = update?.prices[a.fuel];
  if (update?.status !== "open" || !price || price <= 0) return null;
  const below = price <= a.target;
  return below === a.below ? null : { below, price };
}
