import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ClaimHint } from "@/components/ClaimHint";
import { LeagueTag } from "@/components/LeagueTag";
import { PlayerLink } from "@/components/PlayerLink";
import { eventStandings, getCurrentUser, getEventSnapshot, getLeague, getLeagueEvents, getSeasonStandings, getSeasonTable } from "@/lib/data";
import { PlayerTitle } from "@/components/PlayerTitle";

export default function TablaPage({ params }: PageProps<"/ligas/[id]/tabla">) {
  return (
    <Suspense fallback={<p className="empty">Cargando la tabla…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = await getLeague(id);
  if (!league) notFound();
  const [events, user] = await Promise.all([getLeagueEvents(id), getCurrentUser()]);
  const running = events.find((e) => e.status === "running");
  const [{ table: season, rows, finished }, closing] = await Promise.all([getSeasonTable(league, events), getSeasonStandings(id)]);
  const max = season[0]?.points || 1;
  const titleOf = new Map(rows.map((r) => [r.player_id, r.players]));
  const rankIn = (pid: string, eid: string) => rows.find((r) => r.player_id === pid && r.event_id === eid)?.final_rank;
  const current = running ? eventStandings(await getEventSnapshot(running.id)) : null;
  const me = user?.playerId;

  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>Tabla de la liga</p>
          <h1 style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            {league.name} <LeagueTag kind={league.kind} />
          </h1>
          {closing[0] ? (
            <h2 style={{ marginTop: 6 }}>🏆 {closing[0].name}, campeón de la temporada con {closing[0].points} puntos</h2>
          ) : (
            season[0] && <h2 style={{ marginTop: 6 }}>{season[0].name} lidera con {season[0].points} puntos</h2>
          )}
        </div>
      </div>
      {closing.length > 0 && (
        <section className="card">
          <h3>Top {closing.length} final de la temporada</h3>
          <div className="scroll">
            <table>
              <thead><tr><th>#</th><th>Jugador</th><th className="n">Fechas</th><th className="n">Puntos</th><th className="n">Premio</th></tr></thead>
              <tbody>
                {closing.map((p) => (
                  <tr key={p.player_id} className={p.player_id === me ? "mine" : ""}>
                    <td><span className="pos">{p.rank}</span></td>
                    <td><PlayerLink id={p.player_id} name={p.name} /></td>
                    <td className="n">{p.events}</td>
                    <td className="n"><b>{p.points}</b></td>
                    <td className="n">{p.prize ? `$${p.prize.toLocaleString("es-AR")}` : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {!user && season.length > 0 && <ClaimHint />}
      <div className="grid">
        <section className="card" style={{ margin: 0 }}>
          <h3>Tabla de la temporada</h3>
          <p className="note">
            El top {league.season_points.length} de cada fecha suma {league.season_points.join(", ")} puntos
            {league.attendance_points ? <>, y cada fecha jugada suma {league.attendance_points} {league.attendance_points === 1 ? "punto" : "puntos"} más por asistencia</> : null}.
            Desempate: más fechas ganadas, después el mejor puesto en la última fecha.
          </p>
          {season.length ? (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>#</th><th>Jugador</th>
                    {finished.map((e) => <th key={e.id} className="n">F{e.number}</th>)}
                    <th className="n">Puntos</th>
                  </tr>
                </thead>
                <tbody>
                  {season.map((p, i) => (
                    <tr key={p.playerId} className={p.playerId === me ? "mine" : ""}>
                      <td><span className="pos">{i + 1}</span></td>
                      <td>
                        <PlayerLink id={p.playerId} name={p.name} />
                        <PlayerTitle title={titleOf.get(p.playerId)?.title} motto={titleOf.get(p.playerId)?.motto} small />
                        <div className="bar" style={{ width: `${Math.round((p.points / max) * 100)}%`, height: 6, marginTop: 4, opacity: 0.8 }} />
                      </td>
                      {finished.map((e) => <td key={e.id} className="n">{rankIn(p.playerId, e.id) ?? "-"}</td>)}
                      <td className="n"><b>{p.points}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty">Todavía no terminó ninguna fecha.</p>
          )}
        </section>
        {current && running && (
          <section className="card" style={{ margin: 0 }}>
            <h3>Fecha {running.number}, en curso</h3>
            <p className="note">Desempates: % de victorias de rivales (OMW) y de los rivales de los rivales (OOMW).</p>
            <div className="scroll">
              <table>
                <thead><tr><th>#</th><th>Jugador</th><th className="n">V-D-E</th><th className="n">Pts</th><th className="n">OMW</th></tr></thead>
                <tbody>
                  {current.map((p, i) => (
                    <tr key={p.id} className={p.id === me ? "mine" : ""}>
                      <td>{i + 1}</td><td><PlayerLink id={p.id} name={p.name} /></td>
                      <td className="n">{p.wins}-{p.losses}-{p.ties}</td>
                      <td className="n"><b>{p.points}</b></td>
                      <td className="n">{(p.omw * 100).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
