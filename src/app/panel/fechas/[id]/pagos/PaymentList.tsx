"use client";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useOptimistic, useState } from "react";
import { money } from "@/lib/format";
import { paymentTotals, type PaymentRow, type PayMethod } from "@/lib/payments";
import { setEntryPayment } from "../../../actions";

const LABEL = { cash: "Efectivo", transfer: "Transferencia", credits: "Créditos" } as const;
type Filter = "all" | "unpaid" | "paid";
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function PaymentList({ eventId, fee, rows: saved, finished }: { eventId: string; fee: number; rows: PaymentRow[]; finished: boolean }) {
  const router = useRouter();
  const [rows, mark] = useOptimistic(saved, (cur, c: { id: string; method: PayMethod | null }) =>
    cur.map((r) => (r.player_id === c.id ? { ...r, method: c.method, amount: c.method ? fee : 0, transferNotice: !c.method && !!r.transferRef } : r)),
  );
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  // Los que se marcan con un filtro puesto se quedan en su lugar hasta cambiar de filtro:
  // si la lista se corriera sola, sería fácil marcar al de abajo sin querer.
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const t = paymentTotals(rows, fee);

  // Mientras se juega van apareciendo jugadores (TOM, QR): se refresca solo.
  useEffect(() => {
    if (finished) return;
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    const timer = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [finished, router]);

  const set = (r: PaymentRow, method: PayMethod | null) => {
    setErr(null);
    setTouched((s) => new Set(s).add(r.player_id));
    setSaving((s) => new Set(s).add(r.player_id));
    startTransition(async () => {
      mark({ id: r.player_id, method });
      let error: string | undefined;
      try {
        error = (await setEntryPayment(eventId, r.player_id, method)).error;
      } catch {
        error = "no hay conexión. Probá de nuevo.";
      }
      startTransition(() => {
        if (error) setErr(`No se guardó el pago de ${r.display_name}: ${error}`);
        setSaving((s) => {
          const n = new Set(s);
          n.delete(r.player_id);
          return n;
        });
      });
    });
  };

  const needle = plain(q.trim());
  const shown = rows.filter(
    (r) =>
      (!needle || plain(r.display_name).includes(needle)) &&
      (filter === "all" || touched.has(r.player_id) || (filter === "paid") === !!r.method),
  );
  const chip = (f: Filter, text: string) => (
    <button type="button" aria-pressed={filter === f} onClick={() => { setFilter(f); setTouched(new Set()); }}>{text}</button>
  );

  return (
    <>
      <section className="card paysum" aria-label="Totales">
        <div className="paynums">
          <div><span>Cobrado</span><b className="ok-t">{money(t.collected)}</b></div>
          <div><span>Falta cobrar</span><b className={t.missing ? "due" : ""}>{money(t.missing)}</b></div>
        </div>
        <progress value={t.paid} max={t.total || 1} aria-label="Jugadores que pagaron" />
        <p className="note">
          <b>{t.paid} de {t.total}</b> pagaron · Efectivo {money(t.cash)} · Transferencia {money(t.transfer)}
          {t.credits > 0 && <> · Con créditos {money(t.credits)}</>}
        </p>
      </section>

      <div className="paytools">
        <input id="pay_search" type="search" placeholder="Buscar jugador" aria-label="Buscar jugador" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="storecats">
          {chip("all", `Todos (${t.total})`)}
          {chip("unpaid", `Faltan (${t.unpaid})`)}
          {chip("paid", `Pagaron (${t.paid})`)}
        </div>
      </div>
      {err && <p className="err" role="alert">{err}</p>}

      {shown.length ? (
        <ul className="paylist">
          {shown.map((r) => {
            const busy = saving.has(r.player_id);
            return (
              <li key={r.player_id} className={r.method ? "paid" : ""}>
                <div className="who">
                  <b>{r.display_name}</b>
                  {!r.arrived && <span className="note">Se anotó, no llegó</span>}
                  {r.transferNotice && <span className="note due">Avisó transferencia{r.transferRef && `: ${r.transferRef}`}</span>}
                </div>
                {r.method ? (
                  <div className="acts">
                    <span className="pill ok">{LABEL[r.method]}{r.amount !== fee && ` ${money(r.amount)}`}</span>
                    {r.method !== "credits" && (
                      <button className="ghost" disabled={busy} aria-label={`Deshacer el pago de ${r.display_name}`} onClick={() => set(r, null)}>Deshacer</button>
                    )}
                  </div>
                ) : (
                  <div className="acts">
                    <button disabled={busy} aria-label={`${r.display_name} pagó en efectivo`} onClick={() => set(r, "cash")}>Efectivo</button>
                    <button disabled={busy} className={r.transferNotice ? "pri" : ""} aria-label={`${r.display_name} pagó por transferencia`} onClick={() => set(r, "transfer")}>Transfer.</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="empty">{rows.length ? (filter === "unpaid" && !needle ? "Pagaron todos." : "No hay jugadores con ese filtro.") : "Todavía no hay jugadores en esta fecha."}</p>
      )}
      <p className="note">Entrada: {money(fee)}. Si alguien no aparece, agregalo en la página de la fecha o esperá a que TOM suba el torneo.</p>
    </>
  );
}
