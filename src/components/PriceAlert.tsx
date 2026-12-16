"use client";
import { useState, useEffect } from "react";
import { useT } from "@/i18n";
import { favoritesStore, type Settings } from "@/lib/store";
import { FUEL_LABELS } from "@/lib/types";
import { Button } from "./Button";

const key = process.env.NEXT_PUBLIC_VAPID_KEY;
const expiration = () => Date.now()+30*86400000;
const storage = "tp:alert";
type Saved = { label: string; expires: number };
async function request(method: string, value: unknown) {
  const response = await fetch("/api/alerts", { method, headers:{"Content-Type":"application/json"},
    body:JSON.stringify(value), signal:AbortSignal.timeout(10000) });
  if (!response.ok) throw Error();
}
export async function stopAlert() {
  if (localStorage.getItem(storage) && "serviceWorker" in navigator && "PushManager" in window) {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await request("DELETE",sub);
      await sub.unsubscribe();
    }
  }
  localStorage.removeItem(storage);
}

export function PriceAlert({settings}:{settings:Settings}) {
  const {t} = useT();
  const favs = favoritesStore.use();
  const [id,select] = useState("");
  const [active,setActive] = useState<Saved|null>(null);
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  const station = (favs.find(f => f.station.id===id) ?? favs[0])?.station;
  const target = settings.targets[settings.fuel];
  useEffect(() => {
    if (!("PushManager" in window && "serviceWorker" in navigator && "Notification" in window)) return;
    void (async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg?.active) return;
      const saved = JSON.parse(localStorage.getItem(storage) || "null");
      if (saved?.expires > Date.now() && await reg.pushManager.getSubscription()) setActive(saved);
      if (key) setReady((await (await fetch("/api/alerts")).json()).enabled);
    })().catch(() => {});
  },[]);
  async function change() {
    setBusy(true);
    setError(false);
    try {
      if (active) {
        await stopAlert();
        setActive(null);
      } else if (station && target && key) {
        if (await Notification.requestPermission() !== "granted") throw Error();
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
        const saved = {label:station.name+" · "+station.street+" "+station.houseNumber+" · "+FUEL_LABELS[settings.fuel]+" ≤ "+target.toFixed(3)+" €/L",expires:expiration()};
        localStorage.setItem(storage,JSON.stringify(saved));
        try {
          await request("POST",{sub,station:station.id,fuel:settings.fuel,target});
        } catch {
          localStorage.removeItem(storage);
          await sub.unsubscribe();
          throw Error();
        }
        setActive(saved);
      }
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  if (!ready && !active) return null;
  return <section className="space-y-3 px-4 py-4 text-sm">
    <strong>{t("push.title")}</strong>
    <p>{t("push.info")}</p>
    {active ? <p>{active.label} · {new Date(active.expires).toLocaleDateString()}</p> :
      station && target ? <>
        <select className="w-full rounded-xl bg-surface-2 p-3" aria-label={t("push.title")} value={station.id} onChange={e=>select(e.target.value)}>
          {favs.map(({station:s})=><option key={s.id} value={s.id}>{s.name} · {s.street} {s.houseNumber}</option>)}
        </select>
        <p>{FUEL_LABELS[settings.fuel]} ≤ {target.toFixed(3)} €/L</p>
      </> : <p>{t("push.need")}</p>}
    {(active || (station && target)) && <Button disabled={busy} onClick={change}>{t(active?"push.off":"push.on")}</Button>}
    {error && <p role="alert">{t("push.error")}</p>}
  </section>;
}
