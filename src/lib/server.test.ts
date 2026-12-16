import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { backend, upstreamError } from "./server";

vi.mock("server-only", () => ({}));
vi.mock("./tankerkoenig", async (original) => ({
  ...(await original<typeof import("./tankerkoenig")>()),
  liveTransport: () => async () => ({ ok: true }),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it("limits uncached live radius searches across requests for 60 seconds", async () => {
  vi.useFakeTimers();
  vi.stubEnv("TANKERKOENIG_MODE", "live");
  vi.stubEnv("TANKERKOENIG_MOCK", "0");
  vi.stubEnv("TANKERKOENIG_API_KEY", "unused-test-placeholder");
  const transport = () => backend(new NextRequest("https://example.org/api/stations"))!.transport;
  await expect(transport()("list.php", {})).resolves.toEqual({ ok: true });
  vi.advanceTimersByTime(59_999);
  const response = await transport()("list.php", {}).then(() => null, upstreamError);
  expect(response?.status).toBe(429);
  expect(response?.headers.get("Retry-After")).toBe("60");
  await expect(transport()("detail.php", {})).resolves.toEqual({ ok: true });
  vi.advanceTimersByTime(1);
  await expect(transport()("list.php", {})).resolves.toEqual({ ok: true });
});
