import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/data";
import { fmtDateShort, money } from "@/lib/format";

export const metadata: Metadata = { title: "Créditos" };

export default function CreditosPage() {
  return (
    <Suspense fallback={<p className="empty">Cargando créditos…</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireUser();
  const supabase = await createClient();

  if (user.isStaff) {
    const [{ data: balances }, { data: players }] = await Promise.all([
      supabase.from("credit_balances").select("player_id, balance"),
      supabase.from("players").select("id, display_name"),
    ]);
    const name = new Map((players ?? []).map((p) => [p.id, p.display_name]));
    const rows = (balances ?? []).sort((a, b) => b.balance - a.balance);
    return (
      <>
        <div className="hero"><div><p className="note" style={{ margin: "0 0 6px" }}>Créditos de tienda</p><h1>Saldos de los jugadores</h1></div></div>
        <section className="card">
          {rows.length ? (
            <table>
              <thead><tr><th>Jugador</th><th className="n">Saldo</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.player_id}><td>{name.get(r.player_id)}</td><td className="n"><b>{money(r.balance)}</b></td></tr>)}</tbody>
            </table>
          ) : <p className="empty">Todavía no hay movimientos.</p>}
          <p className="note">Para ver el detalle de cada jugador o sumar y descontar, entrá a <Link href="/panel/usuarios">Panel → Usuarios</Link>.</p>
        </section>
      </>
    );
  }

  const { data } = user.playerId
    ? await supabase
        .from("credit_transactions")
        .select("id, amount, reason, created_at")
        .eq("player_id", user.playerId)
        .order("created_at", { ascending: false })
    : { data: [] };
  const tx = data ?? [];
  const balance = tx.reduce((s, t) => s + t.amount, 0);
  return (
    <>
      <div className="hero"><div><p className="note" style={{ margin: "0 0 6px" }}>Créditos de tienda</p><h1>Tu saldo para usar en el local</h1></div></div>
      <section className="card">
        <div className="big">{money(balance)}</div>
        <p className="note">Los créditos se ganan por posición en cada fecha y se usan en el local.</p>
        <h3 style={{ marginTop: 18 }}>Movimientos</h3>
        {tx.length ? (
          <table>
            <thead><tr><th>Fecha</th><th>Detalle</th><th className="n">Monto</th></tr></thead>
            <tbody>
              {tx.map((t) => (
                <tr key={t.id}>
                  <td>{fmtDateShort(t.created_at)}</td>
                  <td>{t.reason}</td>
                  <td className="n" style={{ color: t.amount < 0 ? "var(--red)" : "var(--ok)" }}><b>{t.amount > 0 ? "+" : ""}{money(t.amount)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="empty">Todavía no tenés movimientos.</p>}
      </section>
    </>
  );
}
