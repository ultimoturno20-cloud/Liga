"use client";
import { useState, useTransition } from "react";
import { resolveRedemption } from "../actions";

export function ResolveButtons({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const go = (status: "delivered" | "rejected") =>
    start(async () => {
      const r = await resolveRedemption(id, status, note);
      if (r.error) setErr(r.error);
    });
  if (rejecting)
    return (
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <input placeholder="Motivo (opcional)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} style={{ maxWidth: 220 }} />
        <button disabled={pending} onClick={() => go("rejected")}>Rechazar y devolver</button>
        <button disabled={pending} onClick={() => setRejecting(false)}>Volver</button>
        {err && <span className="err">{err}</span>}
      </div>
    );
  return (
    <div className="row" style={{ justifyContent: "flex-end" }}>
      <button className="pri" disabled={pending} onClick={() => go("delivered")}>{pending ? "…" : "Entregado"}</button>
      <button disabled={pending} onClick={() => setRejecting(true)}>Rechazar</button>
      {err && <span className="err">{err}</span>}
    </div>
  );
}
