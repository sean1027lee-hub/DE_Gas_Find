import { afterEach, expect, test, vi } from "vitest";
import { sharedList, reserveCall } from "./shared";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
function replies(...values: unknown[]) {
  vi.stubEnv("UPSTASH_REDIS_REST_URL","https://example.test");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN","test");
  vi.stubGlobal("fetch",vi.fn(async () => Response.json({result:values.shift()})));
}
test("a shared hit preserves the source timestamp",async () => {
  replies(JSON.stringify({fetchedAt:"original"}));
  expect((await sharedList("a",vi.fn())).fetchedAt).toBe("original");
});
test("different regions respect the same cooldown",async () => {
  replies(null,null,"tp:area:b");
  await expect(sharedList("a",vi.fn())).rejects.toMatchObject({status:429});
});
test("shared budget refuses excess calls",async () => {
  replies(121);
  await expect(reserveCall()).rejects.toMatchObject({status:429});
});
