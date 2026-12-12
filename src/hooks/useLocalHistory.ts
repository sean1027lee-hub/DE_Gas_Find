"use client";
import { useEffect, useMemo, useState } from "react";
import type { Benchmarks } from "@/lib/benchmarks";
import type { LatLng } from "@/lib/geo";
import { scenario } from "@/lib/scenario";
import { loadLocalArea, loadLocalIndex, resolveArea, sampleLocalArea, type LocalArea } from "@/lib/localHistory";
import type { Station } from "@/lib/types";

/**
 * Price history for the user's postcode area. Live data: the area file built by
 * the history workflow (null when there is none yet). Mock data: the labelled sample.
 */
export function useLocalHistory(
  origin: LatLng | null,
  stations: Station[] | null,
  source: "live" | "mock" | null,
  benchmarks: Benchmarks | null,
): LocalArea | null {
  const [live, setLive] = useState<{ key: string; area: LocalArea | null } | null>(null);
  const key = origin && source === "live" ? `${origin.lat.toFixed(2)},${origin.lng.toFixed(2)}` : null;
  const sample = useMemo(() => (source === "mock" && benchmarks ? sampleLocalArea(benchmarks) : null), [source, benchmarks]);

  useEffect(() => {
    if (!key || !stations || !origin) return;
    let alive = true;
    (async () => {
      const index = await loadLocalIndex();
      const id = index ? resolveArea(index, origin, stations) : null;
      const area = id ? await loadLocalArea(id) : null;
      if (alive) setLive({ key, area });
    })();
    return () => {
      alive = false;
    };
    // origin is captured through `key` (rounded) so small GPS jitter does not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, stations]);

  if (scenario() === "nohistory") return null;
  if (source === "mock") return sample;
  return live && live.key === key ? live.area : null;
}
