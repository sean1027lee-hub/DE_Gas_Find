"use client";
/**
 * Location + nearby stations. Shows the last result instantly, then refreshes in
 * the background. The exact position never leaves the device: requests use a
 * ~1 km grid and distances are computed locally.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { distanceKm, snapToGrid, type LatLng } from "@/lib/geo";
import { apiQuery, ignoresCache, scenario } from "@/lib/scenario";
import {
  lastResultStore,
  refreshFavoriteSnapshots,
  settingsStore,
  updateSettings,
  type LocationMode,
  type Place,
} from "@/lib/store";
import type { ApiError, StationsResponse } from "@/lib/types";

export interface Origin extends Place {
  mode: LocationMode;
}

export type LocError = "denied" | "unavailable" | "timeout" | "unsupported";

export type FetchStatus = "idle" | "loading" | "refreshing" | "ready" | "error";

export interface FetchError {
  code: ApiError["code"] | "offline" | "network";
  message: string;
  retryAt?: number;
  receivedAt?: number;
}

/** Always fetch the max radius: radius chips then switch instantly without a request. */
const FETCH_RADIUS = 25;
const FRESH_MS = 5 * 60_000;
/** Refetch when the origin moved further than this from the last request. */
const REFETCH_DISTANCE_KM = 1;

/** GPS origin without a place name yet; the UI shows "현재 위치" (translated). */
export const GPS_LABEL = "";

async function fetchJson<T>(url: string, timeoutMs = 10_000): Promise<T> {
  if (scenario() === "offline") throw { code: "offline", message: "오프라인 상태예요." } satisfies FetchError;
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw {
      code: navigator.onLine ? "network" : "offline",
      message: navigator.onLine ? "서버에 연결하지 못했어요." : "오프라인 상태예요.",
    } satisfies FetchError;
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null;
    if (res.status === 429) {
      const seconds = Number(res.headers.get("Retry-After"));
      const delay = Number.isFinite(seconds) && seconds > 0 ? seconds : 60;
      throw { code: "rate_limited", message: "Too many requests", receivedAt: Date.now(), retryAt: Date.now() + delay * 1000 } satisfies FetchError;
    }
    throw { code: body?.code ?? "upstream", message: body?.error ?? "가격을 불러오지 못했어요." } satisfies FetchError;
  }
  return res.json() as Promise<T>;
}

const labelCache = new Map<string, string>();

async function reverseLabel(p: LatLng): Promise<string | null> {
  const g = snapToGrid(p);
  const key = `${g.lat},${g.lng}`;
  if (labelCache.has(key)) return labelCache.get(key)!;
  try {
    const { label } = await fetchJson<{ label: string | null }>(`/api/geocode?lat=${g.lat}&lng=${g.lng}`, 5000);
    if (label) labelCache.set(key, label);
    return label;
  } catch {
    return null;
  }
}

function getPosition(): Promise<GeolocationPosition> {
  if (scenario() === "denied") return Promise.reject({ code: 1, message: "scenario: denied" });
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 10_000,
      maximumAge: 60_000,
    }),
  );
}

async function permissionState(): Promise<PermissionState | "unknown"> {
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state;
  } catch {
    return "unknown";
  }
}

export function useNearby(enabled: boolean) {
  const stored = lastResultStore.use();
  // State previews (?scenario=loading|empty|error) start without cached data.
  const [fetchedThisSession, setFetchedThisSession] = useState(false);
  const last = ignoresCache() && !fetchedThisSession ? null : stored;
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<LocError | null>(null);
  /** Origin restored from the last session instead of a fresh GPS fix. */
  const [stalePosition, setStalePosition] = useState(false);
  const [status, setStatus] = useState<FetchStatus>("idle");
  const [error, setError] = useState<FetchError | null>(null);
  const requestId = useRef(0);
  const lastLocateAt = useRef(0);

  const load = useCallback(async (target: Place, force: boolean) => {
    const id = ++requestId.current;
    const current = ignoresCache() ? null : lastResultStore.get();
    if (!force && current) {
      const age = Date.now() - new Date(current.response.fetchedAt).getTime();
      const moved = distanceKm(current.origin, target);
      if (age < FRESH_MS && moved < REFETCH_DISTANCE_KM) {
        setError(null);
        setStatus("ready");
        return;
      }
    }
    const hasNearbyData = current && distanceKm(current.origin, target) < REFETCH_DISTANCE_KM;
    setStatus(hasNearbyData ? "refreshing" : "loading");
    setError(null);
    const g = snapToGrid(target);
    try {
      const response = await fetchJson<StationsResponse>(
        `/api/stations?lat=${g.lat}&lng=${g.lng}&rad=${FETCH_RADIUS}${apiQuery()}`,
      );
      if (id !== requestId.current) return;
      lastResultStore.set({ response, origin: { lat: target.lat, lng: target.lng, label: target.label } });
      setFetchedThisSession(true);
      refreshFavoriteSnapshots(response.stations);
      setStatus("ready");
    } catch (e) {
      if (id !== requestId.current) return;
      setError(e as FetchError);
      setStatus("error");
    }
  }, []);

  const gpsRequest = useRef(0);
  const applyOrigin = useCallback(
    (next: Origin, force = false) => {
      if (next.mode !== "gps") { gpsRequest.current++; setLocating(false); }
      setOrigin(next);
      void load(next, force);
    },
    [load],
  );

  /** Ask for GPS. Only call from a user gesture, or when permission was granted before. */
  const locate = useCallback(async () => {
    if (!("geolocation" in navigator)) {
      setLocError("unsupported");
      return false;
    }
    const gpsId = ++gpsRequest.current;
    setLocating(true);
    setLocError(null);
    try {
      const pos = await getPosition();
      if (gpsId !== gpsRequest.current) return false;
      lastLocateAt.current = Date.now();
      setStalePosition(false);
      const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      updateSettings({ locationMode: "gps", gpsGranted: true });
      applyOrigin({ ...p, label: GPS_LABEL, mode: "gps" });
      void reverseLabel(p).then((label) => {
        if (label) setOrigin((o) => (o && o.mode === "gps" && o.lat === p.lat && o.lng === p.lng ? { ...o, label } : o));
      });
      return true;
    } catch (e) {
      if (gpsId !== gpsRequest.current) return false;
      const code = (e as GeolocationPositionError).code;
      const err: LocError = code === 1 ? "denied" : code === 3 ? "timeout" : "unavailable";
      setLocError(err);
      if (err === "denied") updateSettings({ gpsGranted: false });
      // Never leave the user on an empty screen: fall back to home.
      setOrigin((o) => {
        if (o) return o;
        const { home } = settingsStore.get();
        const fallback: Origin = { ...home, mode: "home" };
        void load(fallback, false);
        return fallback;
      });
      return false;
    } finally {
      if (gpsId === gpsRequest.current) setLocating(false);
    }
  }, [applyOrigin, load]);

  const selectHome = useCallback(() => {
    const { home } = settingsStore.get();
    updateSettings({ locationMode: "home" });
    setLocError(null);
    setStalePosition(false);
    applyOrigin({ ...home, mode: "home" });
  }, [applyOrigin]);

  const selectPlace = useCallback(
    (place: Place) => {
      updateSettings({ locationMode: "place", place });
      setLocError(null);
      setStalePosition(false);
      applyOrigin({ ...place, mode: "place" });
    },
    [applyOrigin],
  );

  const refresh = useCallback(async () => {
    if (origin?.mode === "gps" && Date.now() - lastLocateAt.current > 60_000) {
      const ok = await locate();
      if (ok) return;
    }
    const target = origin ?? lastResultStore.get()?.origin;
    if (target) await load(target, true);
  }, [origin, locate, load]);

  // Boot: decide the origin once the app is ready.
  const booted = useRef(false);
  useEffect(() => {
    if (!enabled || booted.current) return;
    booted.current = true;
    const s = settingsStore.get();
    void (async () => {
      if (s.locationMode === "home") return selectHome();
      if (s.locationMode === "place" && s.place) return selectPlace(s.place);
      const state = await permissionState();
      // iOS web apps often report "prompt" again on launch; once the user has granted
      // access through our button we re-request without another tap.
      if (state === "granted" || (state !== "denied" && s.gpsGranted)) {
        await locate();
        return;
      }
      const cached = lastResultStore.get();
      if (state === "denied") setLocError("denied");
      if (cached && state !== "denied") {
        setStalePosition(true);
        applyOrigin({ ...cached.origin, mode: "gps" });
      } else {
        applyOrigin({ ...s.home, mode: "home" });
      }
    })();
  }, [enabled, locate, selectHome, selectPlace, applyOrigin]);

  // Coming back to the app: re-locate / refresh if stale.
  useEffect(() => {
    if (!enabled) return;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const current = lastResultStore.get();
      const age = current ? Date.now() - new Date(current.response.fetchedAt).getTime() : Infinity;
      if (origin?.mode === "gps" && settingsStore.get().gpsGranted && Date.now() - lastLocateAt.current > 120_000) {
        void locate();
      } else if (origin && age > FRESH_MS) {
        void load(origin, true);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [enabled, origin, locate, load]);

  // Retry automatically when the connection comes back.
  useEffect(() => {
    if (!enabled) return;
    const onOnline = () => origin && void load(origin, false);
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [enabled, origin, load]);

  // Never apply a different town's cached results to the active search.
  const relevant = last && (!origin || distanceKm(last.origin, origin) < REFETCH_DISTANCE_KM) ? last : null;
  return {
    origin,
    /** Where distances are measured from: live origin, else the cached one. */
    effectiveOrigin: (origin ?? last?.origin ?? null) as Place | null,
    data: relevant?.response ?? null,
    dataOrigin: relevant?.origin ?? null,
    status,
    error,
    locating,
    locError,
    stalePosition,
    locate,
    selectHome,
    selectPlace,
    refresh,
  };
}
