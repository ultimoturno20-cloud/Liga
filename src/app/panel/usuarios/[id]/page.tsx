import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RenamePlayer, SetPassword } from "./AccountAdmin";
import { requireStaff } from "@/lib/data";
import { fmtDate, fmtDateShort, money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABEL, type StaffUser } from "@/lib/users";
import { adjustCredits } from "../../actions";
import { LinkPlayer } from "./LinkPlayer";

export const metadata: Metadata = { title: "Usuario · Panel" };

export default function PanelUsuarioPage({ params }: PageProps<"/panel/usuarios/[id]">) {
  return (
    <Suspense fallback={<p className="empty">Cargando usuario…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

type Tx = { id: string; amount: number; reason: string; created_at: string; leagues: { name: string } | null; profiles: { display_name: string } | null };

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: found }, { data: txData }, { data: unlinked }] = await Promise.all([
    supabase.rpc("staff_users").eq("player_id", id).maybeSingle(),
    supabase
      .from("credit_transactions")
      .select("id, amount, reason, created_at, leagues(name), profiles!credit_transactions_created_by_fkey(display_name)")
      .eq("player_id", id)
      .order("created_at", { ascending: false }),
    supabase.rpc("staff_users").is("profile_id", null).order("display_name"),
  ]);
  const u = found as StaffUser | null;
  if (!u) notFound();
  const tx = (txData ?? []) as unknown as Tx[];
  const given = tx.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const used = tx.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);

  const info: [string, string][] = [
    ["Email", u.email ?? "Sin cuenta (importado o cargado a mano)"],
    ["Rol", u.role ? ROLE_LABEL[u.role] : "—"],
    ["Player ID", u.pokemon_id ?? "—"],
    ["Usuario TCG Live", u.tcg_live_user ?? "—"],
    ["Nacimiento", u.birth_date ? fmtDateShort(u.birth_date) : "—"],
    ["Alta", fmtDateShort(u.registered_at)],
    ["Último ingreso", u.last_sign_in_at ? fmtDateShort(u.last_sign_in_at) : "—"],
    ["Fechas jugadas", String(u.events_played)],
    ["Última fecha", u.last_event_at ? fmtDate(u.last_event_at) : "—"],
  ];

  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}><Link href="/panel">Panel</Link> · <Link href="/panel/usuarios">Usuarios</Link></p>
          <h1>{u.display_name} {u.founder && <span className="pill wait">Fundador</span>}</h1>
        </div>
        <Link className="btn" href={`/jugadores/${id}`}>Ver perfil público</Link>
      </div>
      <div className="grid">
        <div>
          <section className="card">
            <h3>Créditos</h3>
            <div className="big">{money(u.balance)}</div>
            <p className="note">Ganó {money(given)} · usó {money(used)}</p>
            <h3 style={{ marginTop: 18 }}>Movimientos</h3>
            {tx.length ? (
              <table className="stack">
                <thead><tr><th>Fecha</th><th>Detalle</th><th>Cargó</th><th className="n">Monto</th></tr></thead>
                <tbody>
                  {tx.map((t) => (
                    <tr key={t.id}>
                      <td data-l="Fecha">{fmtDateShort(t.created_at)}</td>
                      <td data-l="Detalle">{t.reason}{t.leagues && <span className="note"> · {t.leagues.name}</span>}</td>
                      <td data-l="Cargó">{t.profiles?.display_name ?? ""}</td>
                      <td data-l="Monto" className="n" style={{ color: t.amount < 0 ? "var(--red)" : "var(--ok)" }}><b>{t.amount > 0 ? "+" : ""}{money(t.amount)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="empty">Todavía no tiene movimientos.</p>}
          </section>
        </div>
        <div>
          <section className="card">
            <h3>Datos</h3>
            <dl className="info">
              {info.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </section>
          {u.profile_id && (
            <section className="card">
              <h3>Unir con un jugador sin cuenta</h3>
              <p className="note">Si este jugador ya jugó antes de crearse la cuenta (por ejemplo, importado de TOM) y no se vinculó solo, unilo acá: queda un solo jugador con el historial, los créditos y la cuenta. Si tienen Player ID distinto, queda el del jugador sin cuenta.</p>
              <LinkPlayer playerId={id} options={((unlinked ?? []) as StaffUser[]).flatMap((p) => (p.player_id ? [{ id: p.player_id, display_name: p.display_name, pokemon_id: p.pokemon_id }] : []))} />
            </section>
          )}
          <section className="card">
            <h3>Sumar o descontar créditos</h3>
            <form action={adjustCredits} className="form">
              <input type="hidden" name="player_id" value={id} />
              <label>Monto<input name="amount" type="number" inputMode="numeric" min={1} step={1} defaultValue={1000} required /></label>
              <label>Motivo<input name="reason" placeholder="Canje en el local" /></label>
              <div className="row">
                <button className="pri" name="sign" value="+">Sumar</button>
                <button name="sign" value="-">Descontar</button>
              </div>
            </form>
          </section>
          <section className="card">
            <h3>Cambiar nombre</h3>
            <p className="note">Es el nombre que sale en las tablas, las mesas y su perfil.</p>
            <RenamePlayer key={u.display_name} playerId={id} name={u.display_name} />
          </section>
          {u.profile_id && me.role === "admin" && (u.role !== "admin" || u.profile_id === me.id) && (
            <section className="card">
              <h3>Cambiar contraseña</h3>
              <p className="note">Para quien no se acuerda la contraseña y no le llega el mail de recuperación (por ejemplo, porque escribió mal su email). Le ponés una nueva y se la pasás.</p>
              <SetPassword profileId={u.profile_id} email={u.email} />
            </section>
          )}
        </div>
      </div>
    </>
  );
}
