import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LeagueTag } from "@/components/LeagueTag";
import { PlayerLink } from "@/components/PlayerLink";
import { getLeague, getLeagueEvents, getSeasonStandings, getSeasonTable, requireStaff } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { SEASON_TOP, seasonPodium } from "@/lib/season";
import { CloseSeason } from "./CloseSeason";

export default function SeasonClosePage({ params }: PageProps<"/panel/ligas/[id]/temporada">) {
  return (
    <Suspense fallback={<p className="empty">Cargando la temporada…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

const money = (n: number) => (n ? `$${n.toLocaleString("es-AR")}` : "-");

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const league = await getLeague(id);
  if (!league) notFound();
  const events = await getLeagueEvents(id);
  const [{ table, finished }, closed] = await Promise.all([getSeasonTable(league, events), getSeasonStandings(id)]);
  const prizes = league.season_prizes ?? [];
  const top = seasonPodium(table, prizes);
  const total = top.reduce((s, p) => s + p.prize, 0);
  const live = events.filter((e) => e.status === "checkin" || e.status === "running");
  const pending = events.filter((e) => e.status === "scheduled");

  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>
            <Link href="/panel">Panel</Link> · <Link href={`/panel/ligas/${id}`}>{league.name}</Link> · Cierre de temporada
          </p>
          <h1 style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>Cierre de temporada <LeagueTag kind={league.kind} /></h1>
          {league.closed_at && <h2 style={{ marginTop: 6 }}>Cerrada el {fmtDate(league.closed_at)}</h2>}
        </div>
      </div>

      {league.closed_at ? (
        <section className="card">
          <h3>Top {closed.length} final</h3>
          <p className="note">Los premios ya se acreditaron. La tabla final se ve en la página pública de la liga.</p>
          <table>
            <thead><tr><th>#</th><th>Jugador</th><th className="n">Fechas</th><th className="n">Ganadas</th><th className="n">Puntos</th><th className="n">Premio</th></tr></thead>
            <tbody>
              {closed.map((p) => (
                <tr key={p.player_id}>
                  <td><span className="pos">{p.rank}</span></td>
                  <td><PlayerLink id={p.player_id} name={p.name} /></td>
                  <td className="n">{p.events}</td>
                  <td className="n">{p.wins}</td>
                  <td className="n"><b>{p.points}</b></td>
                  <td className="n">{money(p.prize)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        <div className="grid">
          <section className="card" style={{ margin: 0 }}>
            <h3>Top {SEASON_TOP} según la tabla</h3>
            <p className="note">
              Sale de las {finished.length} fechas terminadas, con los mismos desempates de la tabla. Al cerrar se guarda este top,
              se acredita a cada jugador el premio de su puesto y la liga pasa a Terminada.
            </p>
            {top.length ? (
              <table>
                <thead><tr><th>#</th><th>Jugador</th><th className="n">Fechas</th><th className="n">Ganadas</th><th className="n">Puntos</th><th className="n">Premio</th></tr></thead>
                <tbody>
                  {top.map((p) => (
                    <tr key={p.playerId}>
                      <td><span className="pos">{p.rank}</span></td>
                      <td>
                        <PlayerLink id={p.playerId} name={p.name} />
                        {p.tiebreak && <span className="pill wait" style={{ marginLeft: 6 }}>Desempate</span>}
                      </td>
                      <td className="n">{p.events}</td>
                      <td className="n">{p.wins}</td>
                      <td className="n"><b>{p.points}</b></td>
                      <td className="n">{money(p.prize)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="empty">Todavía no terminó ninguna fecha.</p>
            )}
            {top.some((p) => p.tiebreak) && (
              <p className="note">“Desempate”: empata en puntos con el de al lado y el puesto lo definieron las fechas ganadas y el mejor puesto en la última fecha.</p>
            )}
          </section>
          <section className="card" style={{ margin: 0 }}>
            <h3>Premios</h3>
            {prizes.some((n) => n > 0) ? (
              <p className="note">
                Total a acreditar: <b>{money(total)}</b> en créditos de tienda. Se cambian en <Link href={`/panel/ligas/${id}`}>Configuración</Link>, campo “Premios del top 8 de la temporada”.
              </p>
            ) : (
              <p className="note">
                No hay premios cargados: si cerrás así, se guarda el top 8 sin acreditar créditos. Cargalos en <Link href={`/panel/ligas/${id}`}>Configuración</Link>, campo “Premios del top 8 de la temporada”.
              </p>
            )}
            {pending.length > 0 && (
              <p className="note">Ojo: {pending.length === 1 ? "queda 1 fecha programada" : `quedan ${pending.length} fechas programadas`} sin jugar. Si cerrás ahora no cuentan.</p>
            )}
            {live.length > 0 ? (
              <p className="err">La fecha {live.map((e) => e.number).join(", ")} está en juego. Cerrala antes de cerrar la temporada.</p>
            ) : top.length ? (
              <CloseSeason leagueId={id} total={total} />
            ) : null}
          </section>
        </div>
      )}
    </>
  );
}
