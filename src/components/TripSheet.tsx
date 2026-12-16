"use client";
import { useState } from "react";
import { useT } from "@/i18n";
import { formatDistance, formatLitrePrice, formatStreet } from "@/lib/format";
import { commuteStore, type Place } from "@/lib/store";
import type { RankedStation } from "@/lib/pricing";
import { readTrack, routeDistance, viaUrl } from "@/lib/trip";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { PlaceSearch } from "./PlaceSearch";
import { stationTitle } from "./station-text";

function routingEndpoint() {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_OSRM_URL ?? "");
    return url.protocol === "https:" ? url : null;
  } catch { return null; }
}

const endpoint = routingEndpoint();

export function TripSheet({start, stations, close}: {start: Place; stations: RankedStation[]; close: () => void}) {
  const { t } = useT();
  const saved = commuteStore.use();
  const [end, setEnd] = useState<Place | null>(null);
  const [track, setTrack] = useState<[number,number][] | null>(null);
  const [badFile, setBadFile] = useState(false);
  async function importTrack(file?: File) {
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw Error();
      const points = readTrack(await file.text());
      setTrack(points);
      setLine(points);
      setBadFile(false);
    } catch { setBadFile(true); }
  }
  const [line, setLine] = useState<[number,number][] | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [km, setKm] = useState(1);
  async function findRoute(end: Place | null) {
    if (!end || !endpoint) return;
    setState("loading");
    try {
      const pair = (p: Place) => p.lng.toFixed(3) + "," + p.lat.toFixed(3);
      const url = new URL(endpoint);
      url.pathname = url.pathname.replace(/\/$/, "") + "/route/v1/driving/" + pair(start) + ";" + pair(end);
      url.search = "?overview=full&geometries=geojson&steps=false";
      const r = await fetch(url, { signal: AbortSignal.timeout(10000), credentials: "omit", referrerPolicy: "no-referrer" });
      if (!r.ok) throw Error();
      const coords = (await r.json()).routes?.[0]?.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2 || coords.length > 50000 ||
        !coords.every(c => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0])<=180 && Math.abs(c[1])<=90)) throw Error();
      setLine(coords);
      setState("idle");
    } catch { setState("error"); }
  }
  const from = track ? {lng:track[0][0],lat:track[0][1]} : start;
  const to = track ? {lng:track[track.length-1][0],lat:track[track.length-1][1]} : end;
  const candidates = stations.map(item => ({item, distance: line ? routeDistance(item.station, line) : item.distanceKm}))
    .filter(x => !line || x.distance <= km).sort((a,b) => a.item.price - b.item.price || a.distance - b.distance);
  return (
    <BottomSheet open onClose={close} title={t("find.stop")}>
      <p className="mb-3 text-sm text-ink-2">{t(track ? "find.trackNote" : "find.tripNote")}</p>
      <p className="mb-3 font-bold">{track ? t("find.track") : <>{start.label} → {end?.label ?? t("find.destination")}</>}</p>
      {!to ? <>
        {saved && <div className="mb-3 rounded-2xl bg-surface-2 p-3">
          <strong>{t("find.commute")} · {saved.label}</strong>
          {endpoint && <p className="my-2 text-sm">{t("find.routeNote",{host:endpoint.host})}</p>}
          <Button onClick={()=>{setEnd(saved); if (endpoint) void findRoute(saved);}}>
            {endpoint ? t("find.trip") : saved.label}
          </Button>
          <Button variant="ghost" onClick={()=>commuteStore.clear()}>{t("find.clearCommute")}</Button>
        </div>}
        <PlaceSearch onPick={setEnd} />
        <label className="mt-4 block rounded-2xl bg-surface-2 p-4 text-sm">
          <strong>{t("find.gpx")}</strong>
          <span className="my-2 block text-ink-2">{t("find.local")}</span>
          <input type="file" className="w-full file:mr-2 file:min-h-11 file:rounded-xl file:bg-surface file:px-3" accept=".gpx,application/gpx+xml"
            onChange={e => { void importTrack(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {badFile && <p role="alert">{t("find.badFile")}</p>}
      </> : <>
        <Button variant="secondary" disabled={state==="loading"} onClick={() => {setEnd(null); setTrack(null); setLine(null); setState("idle");}}>{t("common.change")}</Button>
        {end && <Button variant="ghost" onClick={()=>saved===end ? commuteStore.clear() : commuteStore.set(end)}>
          {t(saved===end ? "find.clearCommute" : "find.saveCommute")}
        </Button>}
        {endpoint && !line && <div className="mt-3 space-y-2">
          <p className="text-sm text-ink-2">{t("find.routeNote", {host:endpoint.host})}</p>
          <Button disabled={state==="loading"} onClick={()=>findRoute(end)}>{t(state==="loading" ? "common.loading" : "find.trip")}</Button>
          {state==="error" && <p role="status">{t("find.routeError")}</p>}
        </div>}
        {line && <select className="mt-2 min-h-11 w-full rounded-xl bg-surface-2 px-2" aria-label={t("find.trip")} value={km} onChange={e => setKm(Number(e.target.value))}>
          {[0.5,1,2,5].map(n => <option key={n} value={n}>{t("find.nearRoute",{km:formatDistance(n)})}</option>)}
        </select>}
        <p className="my-2 text-sm text-ink-2">{t(line ? "find.corridor" : "find.direct")}</p>
        {!candidates.length && <p className="py-5">{t("find.noMatch")}</p>}
        <ul className="mt-3 divide-y divide-line">
          {candidates.map(({item:{station,price},distance}) => <li key={station.id}>
            <a href={viaUrl(from,station,to)} target="_blank" rel="noopener noreferrer" className="block py-4">
              <strong>{stationTitle(station)} · {formatLitrePrice(price)}</strong>
              <p className="text-sm text-ink-2">{formatStreet(station.street,station.houseNumber)} · {formatDistance(distance)}</p>
              <span className="text-sm font-bold text-accent">{t("find.via")} ↗</span>
            </a>
          </li>)}
        </ul>
      </>}
    </BottomSheet>
  );
}
