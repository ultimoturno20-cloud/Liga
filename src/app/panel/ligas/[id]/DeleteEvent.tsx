"use client";
import { useState, useTransition } from "react";
import { deleteEvent } from "../../actions";

/** Borrar una fecha creada por error: pide un segundo toque para confirmar. */
export function DeleteEvent({ id, label }: { id: string; label: string }) {
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (err) return <span className="err">{err}</span>;
  return sure ? (
    <span className="confirm">
      <button
        type="button"
        className="danger"
        disabled={pending}
        onClick={() => start(async () => { const r = await deleteEvent(id); if (r?.error) setErr(r.error); })}
      >
        {pending ? "Borrando…" : `Sí, borrar ${label}`}
      </button>
      <button type="button" className="ghost" onClick={() => setSure(false)} disabled={pending}>No</button>
    </span>
  ) : (
    <button type="button" className="ghost" onClick={() => setSure(true)} aria-label={`Eliminar ${label}`}>Eliminar</button>
  );
}
