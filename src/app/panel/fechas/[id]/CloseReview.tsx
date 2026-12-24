"use client";
import { useState, useTransition } from "react";
import type { CloseReview as Review } from "@/lib/closeReview";
import { money } from "@/lib/format";
import { closeEvent, reviewCloseEvent } from "../../actions";

const LEVEL = { block: ["bad", "Falta"], warn: ["wait", "Mirar"], ok: ["ok", "Bien"] } as const;

/** Antes de cerrar muestra qué falta, qué conviene mirar y el top 8 que va a quedar. */
export function CloseReview({ eventId, onClosed }: { eventId: string; onClosed: (sent: number) => void }) {
  const [review, setReview] = useState<Review | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const load = () =>
    start(async () => {
      const r = await reviewCloseEvent(eventId);
      if ("error" in r) {
        setReview(null);
        setErr(r.error);
        return;
      }
      setErr(null);
      setReview(r);
    });
  const close = ({ order, prizes }: Review) =>
    start(async () => {
      const r = await closeEvent(eventId, { order, prizes });
      if ("error" in r) {
        setReview(null);
        setErr(r.error ?? "No se pudo cerrar.");
        return;
      }
      onClosed(r.sent);
    });

  if (!review) {
    return (
      <div style={{ marginTop: 12 }}>
        <button className="pri" disabled={pending} onClick={load}>{pending ? "Revisando…" : "Revisar y cerrar la fecha"}</button>
        {err && <p className="err" role="alert" style={{ marginTop: 10 }}>{err}</p>}
      </div>
    );
  }

  const total = review.top.reduce((s, p) => s + p.credits, 0);
  return (
    <div style={{ marginTop: 16 }}>
      <h3 style={{ marginBottom: 10 }}>Antes de cerrar</h3>
      <ul className="checks">
        {review.checks.map((c) => (
          <li key={c.text}>
            <span className={`pill ${LEVEL[c.level][0]}`}>{LEVEL[c.level][1]}</span>
            <span>{c.text}</span>
          </li>
        ))}
      </ul>
      {!review.blocked && (
        <>
          <h3>Así queda el top {review.top.length}</h3>
          <table>
            <thead><tr><th>#</th><th>Jugador</th><th className="n">Puntos</th><th className="n">Créditos</th></tr></thead>
            <tbody>
              {review.top.map((p) => (
                <tr key={p.id}>
                  <td><span className="pos">{p.place}</span></td>
                  <td>{p.name}{p.tiebreak && <> <span className="pill wait">Desempate</span></>}<br /><span className="note">{p.record}</span></td>
                  <td className="n"><b>{p.points}</b></td>
                  <td className="n">{p.credits ? money(p.credits) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">Al cerrar se guardan los puestos, se acreditan los créditos y se avisa a los jugadores. No se puede deshacer.</p>
        </>
      )}
      <div className="row">
        {!review.blocked && (
          <button className="pri" disabled={pending} onClick={() => close(review)}>
            {pending ? "Un momento…" : total ? `Cerrar y acreditar ${money(total)}` : "Cerrar la fecha"}
          </button>
        )}
        <button disabled={pending} onClick={load}>Revisar de nuevo</button>
        <button className="ghost" disabled={pending} onClick={() => setReview(null)}>Todavía no</button>
      </div>
    </div>
  );
}
