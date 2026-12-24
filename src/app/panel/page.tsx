import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LeagueTag } from "@/components/LeagueTag";
import { UnclosedEvents } from "@/components/UnclosedEvents";
import { createClient } from "@/lib/supabase/server";
import { getLeagues, getUnclosedEvents, requireStaff } from "@/lib/data";
import { getDuplicates } from "@/lib/duplicatesData";
import { money } from "@/lib/format";
import type { StaffUser } from "@/lib/users";
import { adjustCredits, createLeague } from "./actions";
import { LeagueForm } from "./LeagueForm";

export const metadata: Metadata = { title: "Panel" };

export default function PanelPage() {
  return (
    <Suspense fallback={<p className="empty">Cargando panel…</p>}>
      <Content />
    </Suspense>
  );
}

const STATUS = { upcoming: "Próxima", active: "En curso", finished: "Terminada" } as const;

async function Content() {
  await requireStaff();
  const supabase = await createClient();
  const [leagues, { data: players }, { data: balances }, unclosed] = await Promise.all([
    getLeagues(),
    supabase.from("players").select("id, display_name").order("display_name"),
    supabase.from("credit_balances").select("player_id, balance"),
    getUnclosedEvents(),
  ]);
  const bal = new Map((balances ?? []).map((b) => [b.player_id, b.balance]));
  return (
    <>
      <div className="hero"><div><p className="note" style={{ margin: "0 0 6px" }}>Panel del organizador</p><h1>Ligas y créditos</h1></div><div className="row"><Link className="btn" href="/panel/usuarios">Usuarios</Link><Link className="btn" href="/panel/catalogo">Catálogo</Link><Link className="btn" href="/sumate/cartel">Cartel con QR</Link><Link className="btn" href="/panel/pc">PC del local</Link><Link className="btn" href="/panel/reportes">Ver reportes</Link></div></div>
      <UnclosedEvents events={unclosed} />
      <Suspense fallback={null}><DuplicatesNotice /></Suspense>
      <div className="grid">
        <div>
          <section className="card">
            <h3>Ligas</h3>
            {leagues.length ? (
              <table>
                <tbody>
                  {leagues.map((l) => (
                    <tr key={l.id}>
                      <td><Link href={`/panel/ligas/${l.id}`}><b>{l.name}</b></Link> <LeagueTag kind={l.kind} /></td>
                      <td><span className="pill">{STATUS[l.status]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="empty">Todavía no hay ligas.</p>}
          </section>
          <section className="card">
            <h3>Sumar o descontar créditos</h3>
            <form action={adjustCredits} className="form">
              <label>
                Jugador
                <select id="player_id" name="player_id" required>
                  {(players ?? []).map((p) => (
                    <option key={p.id} value={p.id}>{p.display_name} ({money(bal.get(p.id) ?? 0)})</option>
                  ))}
                </select>
              </label>
              <label>Monto<input id="amount" name="amount" type="number" inputMode="numeric" min={1} step={1} defaultValue={1000} required /></label>
              <label>Motivo<input id="reason" name="reason" placeholder="Canje en el local" /></label>
              <div className="row">
                <button className="pri" name="sign" value="+">Sumar</button>
                <button name="sign" value="-">Descontar</button>
              </div>
            </form>
          </section>
        </div>
        <section className="card" style={{ margin: 0 }}>
          <h3>Nueva liga</h3>
          <LeagueForm action={createLeague} submit="Crear liga" />
        </section>
      </div>
    </>
  );
}

/** Aviso si hay cuentas que parecen ser del mismo jugador. */
async function DuplicatesNotice() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("staff_users");
  const { open } = await getDuplicates(supabase, (data ?? []) as StaffUser[]);
  const n = new Set(open.map((s) => s.account.player_id)).size;
  if (!n) return null;
  return (
    <section className="card" style={{ marginBottom: 20, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
      <span>{n === 1 ? "Hay una cuenta que puede ser de un jugador que ya jugó sin cuenta." : `Hay ${n} cuentas que pueden ser de jugadores que ya jugaron sin cuenta.`}</span>
      <Link className="btn" href="/panel/usuarios#duplicados">Revisar</Link>
    </section>
  );
}
