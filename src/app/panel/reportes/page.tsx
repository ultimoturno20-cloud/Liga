import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LeagueTag } from "@/components/LeagueTag";
import { PlayerLink } from "@/components/PlayerLink";
import { createClient } from "@/lib/supabase/server";
import { getLeagues, requireStaff } from "@/lib/data";
import { fmtDateShort, money } from "@/lib/format";
import { monthlyReport, type Attendance } from "@/lib/stats";

export const metadata: Metadata = { title: "Reportes" };

export default function ReportesPage({ searchParams }: PageProps<"/panel/reportes">) {
  return (
    <Suspense fallback={<p className="empty">Armando reportes…</p>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const monthName = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;

type EP = { event_id: string; player_id: string; checked_in: boolean; final_rank: number | null; players: { display_name: string }; events: { number: number; starts_at: string; status: string; league_id: string } };

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaff();
  const sp = await searchParams;
  const leagueId = typeof sp.liga === "string" ? sp.liga : "";
  const supabase = await createClient();
  const leagues = await getLeagues();
  const league = leagues.find((l) => l.id === leagueId);

  let epq = supabase
    .from("event_players")
    .select("event_id, player_id, checked_in, final_rank, players(display_name), events!inner(number, starts_at, status, league_id)")
    .in("events.status", ["running", "finished"]);
  let crq = supabase.from("credit_transactions").select("amount, created_at, event_id, league_id");
  if (league) {
    epq = epq.eq("events.league_id", league.id);
    crq = crq.eq("league_id", league.id);
  }
  const [{ data: eps }, { data: credits }] = await Promise.all([epq, crq]);
  // Asistió: hizo check-in o terminó con puesto (las importadas de TOM no tienen check-in).
  const rows = ((eps ?? []) as unknown as EP[]).filter((r) => r.checked_in || r.final_rank !== null);
  const att: Attendance[] = rows.map((r) => ({ eventId: r.event_id, playerId: r.player_id, startsAt: r.events.starts_at }));
  const cr = (credits ?? []).map((c) => ({ amount: c.amount as number, createdAt: c.created_at as string }));
  const months = monthlyReport(att, cr);

  const players = new Set(att.map((a) => a.playerId));
  const eventsSet = new Set(att.map((a) => a.eventId));
  const given = cr.filter((c) => c.amount > 0).reduce((s, c) => s + c.amount, 0);
  const redeemed = cr.filter((c) => c.amount < 0).reduce((s, c) => s - c.amount, 0);

  // Fechas recientes.
  const byEvent = new Map<string, { number: number; startsAt: string; leagueId: string; players: number; credits: number }>();
  for (const r of rows) {
    const e = byEvent.get(r.event_id) ?? { number: r.events.number, startsAt: r.events.starts_at, leagueId: r.events.league_id, players: 0, credits: 0 };
    e.players++;
    byEvent.set(r.event_id, e);
  }
  for (const c of credits ?? []) {
    const e = c.event_id ? byEvent.get(c.event_id) : undefined;
    if (e && c.amount > 0) e.credits += c.amount;
  }
  const recent = [...byEvent.entries()].sort((a, b) => b[1].startsAt.localeCompare(a[1].startsAt)).slice(0, 12);
  const leagueName = new Map(leagues.map((l) => [l.id, l]));

  // Los que más vinieron.
  const visits = new Map<string, { name: string; n: number }>();
  for (const r of rows) {
    const v = visits.get(r.player_id) ?? { name: r.players.display_name, n: 0 };
    v.n++;
    visits.set(r.player_id, v);
  }
  const regulars = [...visits.entries()].sort((a, b) => b[1].n - a[1].n || a[1].name.localeCompare(b[1].name)).slice(0, 10);

  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}><Link href="/panel">Panel</Link> · Reportes</p>
          <h1>{league ? league.name : "Todas las ligas"}</h1>
        </div>
        <form className="row" style={{ alignItems: "center" }}>
          <select name="liga" defaultValue={leagueId} aria-label="Liga" style={{ width: "auto" }}>
            <option value="">Todas las ligas</option>
            {leagues.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <button style={{ flex: "none" }}>Ver</button>
        </form>
      </div>

      <div className="stats">
        <div className="stat"><b>{eventsSet.size}</b><span>Fechas jugadas</span></div>
        <div className="stat"><b>{att.length}</b><span>Asistencias{eventsSet.size ? `, ${(att.length / eventsSet.size).toFixed(1)} por fecha` : ""}</span></div>
        <div className="stat"><b>{players.size}</b><span>Jugadores distintos</span></div>
        <div className="stat"><b>{money(given)}</b><span>Créditos entregados</span></div>
        <div className="stat"><b>{money(redeemed)}</b><span>Créditos canjeados</span></div>
      </div>

      <section className="card">
        <h3>Por mes</h3>
        {months.length ? (
          <div className="scroll">
            <table>
              <thead><tr><th>Mes</th><th className="n">Fechas</th><th className="n">Asistencias</th><th className="n">Distintos</th><th className="n">Nuevos</th><th className="n">Entregados</th><th className="n">Canjeados</th></tr></thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.month}>
                    <td style={{ textTransform: "capitalize" }}>{monthName(m.month)}</td>
                    <td className="n">{m.events}</td>
                    <td className="n">{m.attendance}</td>
                    <td className="n">{m.unique}</td>
                    <td className="n">{m.newPlayers ? <span className="pill ok">+{m.newPlayers}</span> : 0}</td>
                    <td className="n">{money(m.creditsGiven)}</td>
                    <td className="n">{money(m.creditsRedeemed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">Todavía no hay fechas jugadas.</p>
        )}
        <p className="note">Un jugador cuenta como nuevo el mes de su primera fecha{league ? " en esta liga" : ""}. Canjeados son los créditos descontados.</p>
      </section>

      <div className="grid">
        <section className="card" style={{ margin: 0 }}>
          <h3>Fechas recientes</h3>
          {recent.length ? (
            <div className="scroll">
              <table>
                <thead><tr><th>Fecha</th><th>Liga</th><th className="n">Jugadores</th><th className="n">Premios</th></tr></thead>
                <tbody>
                  {recent.map(([id, e]) => {
                    const l = leagueName.get(e.leagueId);
                    return (
                      <tr key={id}>
                        <td><Link href={`/panel/fechas/${id}`}>{fmtDateShort(e.startsAt)}</Link><div className="note">F{e.number}</div></td>
                        <td>{l?.name} {l && <LeagueTag kind={l.kind} />}</td>
                        <td className="n">{e.players}</td>
                        <td className="n">{money(e.credits)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="empty">Sin fechas.</p>}
        </section>
        <section className="card" style={{ margin: 0 }}>
          <h3>Los que más vienen</h3>
          {regulars.length ? (
            <table>
              <tbody>
                {regulars.map(([id, v], i) => (
                  <tr key={id}>
                    <td><span className="pos">{i + 1}</span></td>
                    <td><PlayerLink id={id} name={v.name} /></td>
                    <td className="n">{v.n} fecha{v.n === 1 ? "" : "s"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="empty">Sin datos.</p>}
        </section>
      </div>
    </>
  );
}
