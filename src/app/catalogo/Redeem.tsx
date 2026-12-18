"use client";
import { useState, useTransition } from "react";
import { money } from "@/lib/format";
import { cancelRedemption, redeem, redeemStock } from "./actions";

/** store: es una carta del stock de la tienda (Admin 2.0), no un producto cargado en la liga. */
export function RedeemButton({ id, name, price, canAfford, soldOut, loggedIn, store = false }: { id: string; name: string; price: number; canAfford: boolean; soldOut: boolean; loggedIn: boolean; store?: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (!loggedIn) return <a className="btn" href={store ? "/login?next=/catalogo%3Ftipo%3Dsingles" : "/login?next=/catalogo"}>Entrá para canjear</a>;
  if (soldOut) return <button disabled>Sin stock</button>;
  if (msg?.ok) return <p className="okmsg" style={{ margin: 0 }}>{msg.text}</p>;
  if (!canAfford) return <button disabled title="No te alcanzan los créditos">Te faltan créditos</button>;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {confirm ? (
        <>
          <p className="note" style={{ margin: 0 }}>¿Canjear {name} por {money(price)}? Se descuenta ahora y lo retirás en el local.</p>
          <div className="row">
            <button
              className="pri"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await (store ? redeemStock(id) : redeem(id));
                  setMsg(r.error ? { text: r.error } : { ok: true, text: "¡Listo! Retiralo en el local." });
                  setConfirm(false);
                })
              }
            >
              {pending ? "…" : "Sí, canjear"}
            </button>
            <button disabled={pending} onClick={() => setConfirm(false)}>No</button>
          </div>
        </>
      ) : (
        <button className="pri" onClick={() => { setMsg(null); setConfirm(true); }}>Canjear</button>
      )}
      {msg && !msg.ok && <p className="err" style={{ margin: 0 }}>{msg.text}</p>}
    </div>
  );
}

export function CancelButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button disabled={pending} onClick={() => start(async () => { const r = await cancelRedemption(id); if (r.error) setErr(r.error); })}>
        {pending ? "…" : "Cancelar"}
      </button>
      {err && <span className="err"> {err}</span>}
    </>
  );
}
