"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useT } from "@/i18n";
import { Button } from "./Button";

interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}
interface State {
  installed: boolean;
  install: InstallEvent | null;
  update: ServiceWorker | null;
  ready: boolean;
}
const initial: State = { installed: false, install: null, update: null, ready: false };
const Pwa = createContext({ ...initial, promptInstall: async () => {} });

export function ServiceWorkerProvider({ children }: { children: ReactNode }) {
  const [state, set] = useState(initial);
  useEffect(() => {
    const abort = new AbortController();
    const { signal } = abort;
    const patch = (change: Partial<State>) => {
      if (!signal.aborted) set(old => ({ ...old, ...change }));
    };
    const mode = matchMedia("(display-mode: standalone)");
    const installed = () => patch({ installed: true, install: null });
    const check = () => {
      if (mode.matches || ("standalone" in navigator && navigator.standalone)) installed();
    };
    check();
    mode.addEventListener("change", check, { signal });
    window.addEventListener("appinstalled", installed, { signal });
    window.addEventListener("beforeinstallprompt", event => {
      event.preventDefault();
      patch({ install: event as InstallEvent });
    }, { signal });

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      const sw = navigator.serviceWorker;
      const register = async () => {
        const reg = await sw.register("/sw.js", { updateViaCache: "none" });
        const inspect = () => patch({ update: reg.waiting && sw.controller ? reg.waiting : null });
        const watch = () => {
          inspect();
          reg.installing?.addEventListener("statechange", inspect, { signal });
        };
        reg.addEventListener("updatefound", watch, { signal });
        watch();
        let checked = Date.now();
        document.addEventListener("visibilitychange", () => {
          if (!document.hidden && navigator.onLine && Date.now() - checked > 3600000) {
            checked = Date.now();
            void reg.update().catch(() => {});
          }
        }, { signal });
        sw.addEventListener("controllerchange", inspect, { signal });
        await sw.ready;
        patch({ ready: true });
      };
      void register().catch(() => {});
    }
    return () => abort.abort();
  }, []);
  async function promptInstall() {
    set(old => ({ ...old, install: null }));
    await state.install?.prompt().catch(() => {});
  }
  return <Pwa.Provider value={{ ...state, promptInstall }}>{children}</Pwa.Provider>;
}

export function InstallPanel() {
  const { t } = useT();
  const { installed, install, ready, promptInstall } = useContext(Pwa);
  return <div className="space-y-3 px-4 py-4 text-ui leading-relaxed">
    {installed ? <strong>{t("pwa.installed")}</strong> : install ?
      <Button className="w-full" onClick={promptInstall}>{t("pwa.install")}</Button> :
      <p>{t("set.a2hsText")}</p>}
    {ready && <p className="text-ink-2">{t("pwa.ready")}</p>}
  </div>;
}

export function UpdateNotice() {
  const { t } = useT();
  const { update } = useContext(Pwa);
  if (!update) return null;
  function apply() {
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    update?.postMessage("activate");
  }
  return <div role="status" className="flex items-center justify-between gap-2 rounded-2xl bg-surface-2 px-3 text-ui">
    {t("pwa.available")}
    <Button variant="ghost" onClick={apply}>{t("pwa.apply")}</Button>
  </div>;
}
