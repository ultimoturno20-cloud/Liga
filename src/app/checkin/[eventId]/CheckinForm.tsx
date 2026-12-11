"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { checkIn } from "../../actions";

export function CheckinForm({ eventId, code }: { eventId: string; code: string }) {
  const [state, setState] = useState<"idle" | "ok" | "error">("idle");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const tried = useRef(false);
  const send = (c: string) =>
    start(async () => {
      const r = await checkIn(eventId, c);
      if (r.error) {
        setState("error");
        setErr(r.error);
      } else setState("ok");
    });
  useEffect(() => {
    if (code && !tried.current) {
      tried.current = true;
      send(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  return (
    <div className="login card">
      {state === "ok" ? (
        <>
          <h2>¡Listo, estás adentro!</h2>
          <p className="note">Tu check-in quedó registrado. Los emparejamientos aparecen en Ligas cuando arranque la ronda.</p>
          <Link className="btn pri" href="/ligas">Ver ligas</Link>
        </>
      ) : (
        <>
          <h2>Check-in</h2>
          <p className="note">Ingresá el código que muestra el organizador.</p>
          <form action={(f) => send(String(f.get("code")))} className="login" style={{ margin: 0 }}>
            <label>Código<input id="code" name="code" defaultValue={code} required autoCapitalize="characters" /></label>
            {state === "error" && <p className="err">{err}</p>}
            <button className="pri" disabled={pending}>{pending ? "Enviando…" : "Hacer check-in"}</button>
          </form>
        </>
      )}
    </div>
  );
}
