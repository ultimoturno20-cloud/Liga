"use client";
import { useState, useTransition } from "react";
import { closeSeason } from "./actions";

/** Botón de cierre: pide un segundo toque porque acredita premios y no se puede repetir. */
export function CloseSeason({ leagueId, total }: { leagueId: string; total: number }) {
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (msg) return <p className={msg.ok ? "note" : "err"}>{msg.text}</p>;
  const run = () =>
    start(async () => {
      const r = await closeSeason(leagueId);
      if ("error" in r) setMsg({ ok: false, text: r.error ?? "No se pudo cerrar." });
      else setMsg({ ok: true, text: `Temporada cerrada. Se acreditaron ${r.credited} premios.` });
    });
  return sure ? (
    <span className="confirm">
      <button type="button" className="danger" disabled={pending} onClick={run}>
        {pending ? "Cerrando…" : total ? `Sí, cerrar y acreditar $${total.toLocaleString("es-AR")}` : "Sí, cerrar la temporada"}
      </button>
      <button type="button" className="ghost" onClick={() => setSure(false)} disabled={pending}>No</button>
    </span>
  ) : (
    <button type="button" className="pri" onClick={() => setSure(true)}>Cerrar temporada</button>
  );
}
