"use client";
import { useEffect, useMemo, useState } from "react";
import { loadKorea, sampleKorea, type KoreaData } from "@/lib/korea";
import { scenario } from "@/lib/scenario";

/** Korea comparison data: the daily file in live mode; in mock mode only the labelled sample (?scenario=korea). */
export function useKorea(source: "live" | "mock" | null): KoreaData | null {
  const [live, setLive] = useState<KoreaData | null>(null);
  const sample = useMemo(() => (source === "mock" && scenario() === "korea" ? sampleKorea() : null), [source]);
  useEffect(() => {
    if (source !== "live") return;
    let alive = true;
    loadKorea().then((d) => alive && setLive(d));
    return () => {
      alive = false;
    };
  }, [source]);
  return source === "mock" ? sample : source === "live" ? live : null;
}
