"use client";
import { useEffect, useMemo, useState } from "react";
import { loadKorea, sampleKorea, type KoreaData } from "@/lib/korea";
import { scenario } from "@/lib/scenario";

/**
 * Korea comparison data: the daily file (real Opinet data, also used in mock
 * mode); the labelled sample only with ?scenario=korea in mock mode.
 */
export function useKorea(source: "live" | "mock" | null): KoreaData | null {
  const [live, setLive] = useState<KoreaData | null>(null);
  const sample = useMemo(() => (source === "mock" && scenario() === "korea" ? sampleKorea() : null), [source]);
  useEffect(() => {
    if (source === null || sample) return;
    let alive = true;
    loadKorea().then((d) => alive && setLive(d));
    return () => {
      alive = false;
    };
  }, [source, sample]);
  return sample ?? (source ? live : null);
}
