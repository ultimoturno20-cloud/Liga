"use client";
import { useEffect, useState } from "react";
import { deletePushSubscription, savePushSubscription } from "@/app/actions";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function keyBytes(b64: string) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

type State = "loading" | "unsupported" | "ios" | "denied" | "off" | "on";

/** Botón para activar los avisos de la liga (fechas, rondas y resultados) en este dispositivo. */
export function PushToggle() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      const supported = KEY && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      let next: State;
      if (!supported) {
        // En iPhone los avisos funcionan solo con la página agregada a la pantalla de inicio.
        const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
        next = ios && KEY ? "ios" : "unsupported";
      } else if (Notification.permission === "denied") {
        next = "denied";
      } else {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = await reg?.pushManager.getSubscription();
        next = sub ? "on" : "off";
      }
      if (alive) setState(next);
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function enable() {
    setBusy(true);
    setErr("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const r = await savePushSubscription(json);
      if (r.error) throw new Error(r.error);
      setState("on");
    } catch (e) {
      setErr((e as Error).message || "No se pudo activar");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  if (state === "loading" || state === "unsupported") return null;
  return (
    <div className="push">
      <span className="bi" aria-hidden="true">🔔</span>
      <div style={{ flex: 1 }}>
        <b>Avisos de la liga</b>
        <div className="note">
          {state === "on" && "Activados en este dispositivo. Te avisamos cuando hay fecha nueva, tu mesa en cada ronda y cómo te fue al terminar."}
          {state === "off" && "Enterate al toque de cada fecha nueva, tu mesa y rival en cada ronda y tu puesto al terminar."}
          {state === "denied" && "Bloqueaste las notificaciones. Habilitalas en la configuración del navegador para este sitio."}
          {state === "ios" && "En iPhone: tocá Compartir y \"Agregar a inicio\", abrí la liga desde ese ícono y activalos ahí."}
        </div>
        {err && <div className="err">{err}</div>}
      </div>
      {state === "off" && <button className="pri" onClick={enable} disabled={busy}>{busy ? "Activando…" : "Activar"}</button>}
      {state === "on" && <button onClick={disable} disabled={busy}>{busy ? "…" : "Desactivar"}</button>}
    </div>
  );
}
