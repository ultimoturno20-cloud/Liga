"use client";
import { useState, useTransition } from "react";
import { money } from "@/lib/format";
import { capacityLabel, paymentLabel, type RegistrationPayment, type Signup } from "@/lib/registration";
import { cancelRegistration, checkInRegistered, saveRegistrationSettings, setRegistrationPaid } from "../../actions";

export type AdminRegistration = {
  player_id: string;
  display_name: string;
  status: "registered" | "waitlist" | "cancelled";
  payment: RegistrationPayment;
  paid: boolean;
  paid_amount: number;
  transfer_ref: string | null;
  created_at: string;
};

export function RegistrationAdmin({ eventId, status, capacity, leagueCapacity, fee, open, regs, checkedIn }: {
  eventId: string;
  status: string;
  capacity: number | null;
  leagueCapacity: number | null;
  fee: number;
  open: boolean;
  regs: AdminRegistration[];
  checkedIn: string[];
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [cap, setCap] = useState(capacity === null ? "" : String(capacity));
  const [price, setPrice] = useState(String(fee));
  const [isOpen, setIsOpen] = useState(open);
  const [confirmDrop, setConfirmDrop] = useState<string | null>(null);
  const arrived = new Set(checkedIn);
  const effectiveCap = capacity ?? leagueCapacity;
  const active = regs.filter((r) => r.status !== "cancelled");
  const signups = active as Signup[];
  const registered = active.filter((r) => r.status === "registered");
  const waiting = active.filter((r) => r.status === "waitlist");
  const toRefund = regs.filter((r) => r.status === "cancelled" && r.paid && r.payment === "transfer");
  const collected = registered.filter((r) => r.paid).reduce((a, r) => a + r.paid_amount, 0);
  const transfersToCheck = registered.filter((r) => !r.paid && r.payment === "transfer").length;
  const editable = status !== "finished";
  const missing = registered.filter((r) => !arrived.has(r.player_id)).length;

  const run = (f: () => Promise<{ error?: string; ok?: true }>, ok?: string) =>
    start(async () => {
      const r = await f();
      setMsg(r.error ? r.error : (ok ?? null));
      setConfirmDrop(null);
    });

  return (
    <section className="card" id="inscripcion" style={{ marginTop: 20 }}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <h3 style={{ margin: 0 }}>Inscripción online</h3>
        <span className="pill">{open ? capacityLabel(signups, effectiveCap) : "Cerrada"}</span>
      </div>
      <p className="note">
        Los jugadores se anotan desde la página de la liga. El día de la fecha igual hacen check-in con el QR, o los pasás vos con “Llegó”.
        {fee > 0 && <> Cobrado por adelantado: <b>{money(collected)}</b>{transfersToCheck ? <> · <span style={{ color: "var(--yel)" }}>{transfersToCheck} transferencia{transfersToCheck === 1 ? "" : "s"} para confirmar</span></> : null}.</>}
      </p>

      {editable && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); run(() => saveRegistrationSettings(eventId, { capacity: cap, fee: price, open: isOpen }), "Inscripción guardada"); }}>
          <label>Cupo{capacity === null && leagueCapacity ? ` (vacío = el de la liga: ${leagueCapacity})` : " (vacío = sin límite)"}
            <input id="reg_capacity" type="number" min={2} max={512} value={cap} onChange={(e) => setCap(e.target.value)} />
          </label>
          <label>Entrada en $ (0 = gratis)
            <input id="reg_fee" type="number" min={0} step={100} value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 44 }}>
            <input type="checkbox" checked={isOpen} onChange={(e) => setIsOpen(e.target.checked)} style={{ width: 22, minHeight: 22 }} />
            Inscripción abierta
          </label>
          <button disabled={pending}>Guardar</button>
        </form>
      )}

      {registered.length > 0 ? (
        <table className="stack" style={{ marginTop: 14 }}>
          <thead><tr><th>#</th><th>Jugador</th><th>Pago</th><th>Acción</th></tr></thead>
          <tbody>
            {registered.map((r, i) => (
              <tr key={r.player_id}>
                <td data-l="#">{i + 1}</td>
                <td data-l="Jugador">{r.display_name}{arrived.has(r.player_id) && <> <span className="pill ok">Llegó</span></>}</td>
                <td data-l="Pago">
                  <span className={`pill ${r.paid ? "ok" : r.payment === "transfer" ? "wait" : ""}`}>{paymentLabel(r, fee)}</span>
                  {r.transfer_ref && <span className="note"> {r.transfer_ref}</span>}
                </td>
                <td data-l="Acción">
                  {editable && (
                    <div className="row acts">
                      {!arrived.has(r.player_id) && <button disabled={pending} onClick={() => run(() => checkInRegistered(eventId, r.player_id))}>Llegó</button>}
                      {fee > 0 && !(r.paid && r.payment === "credits") && (
                        <button disabled={pending} className={!r.paid && r.payment === "transfer" ? "pri" : ""} onClick={() => run(() => setRegistrationPaid(eventId, r.player_id, !r.paid, fee))}>
                          {r.paid ? "Desmarcar pago" : r.payment === "transfer" ? "Confirmar transferencia" : "Cobrado"}
                        </button>
                      )}
                      {confirmDrop === r.player_id ? (
                        <>
                          <button disabled={pending} onClick={() => run(() => cancelRegistration(eventId, r.player_id), `${r.display_name} quedó fuera${r.paid && r.payment === "credits" ? " (créditos devueltos)" : ""}`)}>Sí, dar de baja</button>
                          <button disabled={pending} onClick={() => setConfirmDrop(null)}>No</button>
                        </>
                      ) : (
                        <button className="ghost" disabled={pending} onClick={() => setConfirmDrop(r.player_id)}>Dar de baja</button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="empty">Nadie se anotó todavía.</p>
      )}

      {editable && missing > 0 && status !== "running" && (
        <div className="row" style={{ marginTop: 12 }}>
          <button disabled={pending} onClick={() => run(async () => {
            const r = await checkInRegistered(eventId);
            return r.error ? r : { ok: true as const };
          }, "Inscriptos pasados al check-in")}>
            Pasar a los {missing} inscriptos al check-in
          </button>
        </div>
      )}

      {waiting.length > 0 && (
        <>
          <h4 style={{ margin: "16px 0 6px" }}>Lista de espera ({waiting.length})</h4>
          <ol className="reglist">{waiting.map((r) => <li key={r.player_id}>{r.display_name}</li>)}</ol>
          <p className="note">Si alguien se baja o agrandás el cupo, entran en este orden.</p>
        </>
      )}

      {toRefund.length > 0 && (
        <>
          <h4 style={{ margin: "16px 0 6px", color: "var(--yel)" }}>Transferencias para devolver</h4>
          <ul className="reglist">
            {toRefund.map((r) => (
              <li key={r.player_id}>
                {r.display_name} · {money(r.paid_amount)}{" "}
                <button className="ghost" disabled={pending} onClick={() => run(() => setRegistrationPaid(eventId, r.player_id, false, 0), "Marcada como devuelta")}>Ya la devolví</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {msg && <p className="note" role="status">{msg}</p>}
    </section>
  );
}
