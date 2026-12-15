"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { money } from "@/lib/format";
import { capacityLabel, paymentLabel, waitlistPosition, type MyRegistration, type Signup } from "@/lib/registration";
import { cancelMyRegistration, notifyRegistrationTransfer, payRegistrationWithCredits, registerForEvent } from "../../actions";

type Props = {
  eventId: string;
  leagueId: string;
  number: number;
  me: string | null;
  isStaff: boolean;
  checkedIn: boolean;
  reg: {
    signups: Signup[];
    mine: MyRegistration | null;
    capacity: number | null;
    fee: number;
    open: boolean;
    alias: string | null;
    balance: number;
  };
};

export function Registration({ eventId, leagueId, number, me, isStaff, checkedIn, reg }: Props) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [confirmPay, setConfirmPay] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [ref, setRef] = useState("");
  const { signups, mine, capacity, fee, open, alias, balance } = reg;
  const active = mine && mine.status !== "cancelled" ? mine : null;
  const pos = me ? waitlistPosition(signups, me) : null;
  const registered = signups.filter((s) => s.status === "registered");
  const waiting = signups.filter((s) => s.status === "waitlist");

  const run = (f: () => Promise<{ error?: string; ok?: true }>, ok: string) =>
    start(async () => {
      const r = await f();
      setMsg(r.error ? { text: r.error } : { ok: true, text: ok });
      setConfirmPay(false);
      setConfirmCancel(false);
      setShowTransfer(false);
    });

  return (
    <section className="card reg" style={{ marginTop: 20 }}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <h3 style={{ margin: 0 }}>Inscripción a la fecha {number}</h3>
        <span className={`pill ${capacity !== null && registered.length >= capacity ? "bad" : open ? "ok" : ""}`}>
          {open ? capacityLabel(signups, capacity) : "Inscripción cerrada"}
        </span>
      </div>
      <p className="note">
        {fee > 0 ? <>Entrada: <b>{money(fee)}</b>. Podés pagarla ahora con créditos o por transferencia, o pagarla en el local.</> : "Entrada gratis."}
        {" "}El día de la fecha hacé check-in con el QR al llegar.
      </p>

      {checkedIn ? (
        <p className="okmsg">Ya hiciste check-in. ¡Suerte!</p>
      ) : isStaff ? (
        <p className="note"><Link href={`/panel/fechas/${eventId}`}>Ver inscriptos y pagos en el Panel</Link></p>
      ) : !me ? (
        <Link className="btn pri" href={`/login?next=/ligas/${leagueId}`}>Entrá para anotarte</Link>
      ) : !active ? (
        open ? (
          <button className="pri" disabled={pending} onClick={() =>
            start(async () => {
              const r = await registerForEvent(eventId, leagueId);
              setMsg("error" in r ? { text: r.error! } : r.status === "waitlist"
                ? { ok: true, text: "Quedaste en lista de espera. Si se libera un lugar, entrás solo." }
                : { ok: true, text: fee > 0 ? "¡Listo, estás anotado! Si querés, pagá la entrada ahora." : "¡Listo, estás anotado!" });
            })
          }>
            {pending ? "…" : capacity !== null && registered.length >= capacity ? "Anotarme en lista de espera" : "Anotarme"}
          </button>
        ) : (
          <p className="note">El organizador cerró la inscripción online. Podés anotarte en el local.</p>
        )
      ) : (
        <div className="me" style={{ display: "grid", gap: 10 }}>
          {active.status === "waitlist" ? (
            <p style={{ margin: 0 }}><b>Estás en lista de espera</b>{pos ? `, puesto ${pos}` : ""}. Si alguien se baja, entrás automáticamente.</p>
          ) : (
            <p style={{ margin: 0 }}>
              <b>Estás anotado ✓</b>
              {fee > 0 && <> · <span className={`pill ${active.paid ? "ok" : active.payment === "transfer" ? "wait" : ""}`}>{paymentLabel(active, fee)}</span></>}
            </p>
          )}

          {active.status === "registered" && fee > 0 && !active.paid && (
            <div style={{ display: "grid", gap: 8 }}>
              {confirmPay ? (
                <>
                  <p className="note" style={{ margin: 0 }}>¿Pagar {money(fee)} con créditos? Tenés {money(balance)}. Si te bajás antes de la fecha, se devuelven.</p>
                  <div className="row">
                    <button className="pri" disabled={pending} onClick={() => run(() => payRegistrationWithCredits(eventId, leagueId), "Pagada con créditos.")}>{pending ? "…" : "Sí, pagar"}</button>
                    <button disabled={pending} onClick={() => setConfirmPay(false)}>No</button>
                  </div>
                </>
              ) : showTransfer ? (
                <>
                  {alias ? (
                    <p style={{ margin: 0 }}>Transferí <b>{money(fee)}</b> al alias <b style={{ color: "var(--yel)", userSelect: "all" }}>{alias}</b> y avisá acá.</p>
                  ) : (
                    <p className="note" style={{ margin: 0 }}>Pedile el alias al organizador y avisá acá cuando transfieras.</p>
                  )}
                  <label>
                    Número de operación o nombre del titular (opcional)
                    <input id="transfer_ref" value={ref} maxLength={80} onChange={(e) => setRef(e.target.value)} />
                  </label>
                  <div className="row">
                    <button className="pri" disabled={pending} onClick={() => run(() => notifyRegistrationTransfer(eventId, leagueId, ref), "Listo. El organizador confirma la transferencia.")}>{pending ? "…" : "Ya transferí"}</button>
                    <button disabled={pending} onClick={() => setShowTransfer(false)}>Volver</button>
                  </div>
                </>
              ) : active.payment !== "transfer" ? (
                <div className="row">
                  <button className="pri" disabled={pending || balance < fee} title={balance < fee ? "No te alcanzan los créditos" : undefined} onClick={() => { setMsg(null); setConfirmPay(true); }}>
                    Pagar con créditos ({money(balance)})
                  </button>
                  <button disabled={pending} onClick={() => { setMsg(null); setShowTransfer(true); }}>Pagar por transferencia</button>
                </div>
              ) : null}
            </div>
          )}

          {confirmCancel ? (
            <div className="row" style={{ alignItems: "center" }}>
              <span className="note">
                ¿Bajarte de la fecha?{active.paid && active.payment === "credits" ? " Te devolvemos los créditos." : active.payment === "transfer" ? " El organizador te devuelve la transferencia." : ""}
              </span>
              <button disabled={pending} onClick={() => run(() => cancelMyRegistration(eventId, leagueId), "Te bajaste de la fecha.")}>{pending ? "…" : "Sí, bajarme"}</button>
              <button disabled={pending} onClick={() => setConfirmCancel(false)}>No</button>
            </div>
          ) : (
            <div><button className="ghost" disabled={pending} onClick={() => { setMsg(null); setConfirmCancel(true); }}>Bajarme de la fecha</button></div>
          )}
        </div>
      )}
      {msg && <p className={msg.ok ? "okmsg" : "err"} role="status" style={{ marginTop: 10 }}>{msg.text}</p>}

      {signups.length > 0 && (
        <details style={{ marginTop: 12 }}>
          <summary className="note">Quiénes van ({registered.length}{waiting.length ? ` + ${waiting.length} en espera` : ""})</summary>
          <ol className="reglist">
            {registered.map((s) => <li key={s.player_id}>{s.display_name}{s.player_id === me && " (vos)"}</li>)}
          </ol>
          {waiting.length > 0 && (
            <>
              <p className="note" style={{ margin: "8px 0 4px" }}>Lista de espera</p>
              <ol className="reglist">
                {waiting.map((s) => <li key={s.player_id}>{s.display_name}{s.player_id === me && " (vos)"}</li>)}
              </ol>
            </>
          )}
        </details>
      )}
    </section>
  );
}
