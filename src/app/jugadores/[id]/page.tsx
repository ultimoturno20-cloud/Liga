import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LeagueTag } from "@/components/LeagueTag";
import { Avatar } from "@/components/Avatar";
import { PlayerLink } from "@/components/PlayerLink";
import { PushToggle } from "@/components/PushToggle";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, getPlayerMatches } from "@/lib/data";
import { fmtDateShort } from "@/lib/format";
import { avatarUrl } from "@/lib/avatar";
import { computeBadges } from "@/lib/badges";
import { titleText } from "@/lib/titles";
import { FounderButton } from "./FounderButton";
import { playerRecord, winRate } from "@/lib/stats";
import type { LeagueKind } from "@/lib/types";

export const metadata: Metadata = { title: "Jugador" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function PlayerPage({ params }: PageProps<"/jugadores/[id]">) {
  return (
    <Suspense fallback={<p className="empty">Cargando jugador…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

type EventInfo = {
  event_id: string;
  final_rank: number | null;
  dropped: boolean;
  events: { number: number; starts_at: string; status: string; league_id: string; leagues: { id: string; name: string; kind: LeagueKind } };
};

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: player }, { data: eps }, matches, { data: decks }, user] = await Promise.all([
    supabase.from("players").select("id, display_name, tcg_live_user, profile_id, founder, avatar_path, title").eq("id", id).maybeSingle(),
    supabase
      .from("event_players")
      .select("event_id, final_rank, dropped, events(number, starts_at, status, league_id, leagues(id, name, kind))")
      .eq("player_id", id),
    getPlayerMatches(id),
    supabase.from("decklists").select("event_id, archetype").eq("player_id", id),
    getCurrentUser(),
  ]);
  if (!player) notFound();
  const events = ((eps ?? []) as unknown as EventInfo[]).sort((a, b) => b.events.starts_at.localeCompare(a.events.starts_at));
  const deckOf = new Map((decks ?? []).map((d) => [d.event_id, d.archetype as string]));
  const { total, byes, opponents } = playerRecord(matches, id);
  const ids = opponents.slice(0, 8).map((o) => o.id);
  const { data: opps } = ids.length ? await supabase.from("players").select("id, display_name").in("id", ids) : { data: [] };
  const oppName = new Map((opps ?? []).map((o) => [o.id, o.display_name as string]));
  const finished = events.filter((e) => e.final_rank !== null);
  const best = finished.length ? Math.min(...finished.map((e) => e.final_rank!)) : null;
  const top8 = finished.filter((e) => e.final_rank! <= 8).length;
  const wins = finished.filter((e) => e.final_rank === 1).length;
  const isMe = user?.playerId === id;
  const badges = computeBadges(id, {
    events: events.map((e) => ({ eventId: e.event_id, kind: e.events.leagues.kind, rank: e.final_rank, finished: e.events.status === "finished" })),
    matches,
    decks: [...deckOf.entries()].map(([eventId, archetype]) => ({ eventId, archetype })),
    founder: player.founder,
  });
  const earned = badges.filter((b) => b.earned && b.id !== "fundador").length;
  const totalBadges = badges.filter((b) => b.id !== "fundador").length;

  // Arquetipo más jugado.
  const count = new Map<string, number>();
  for (const a of deckOf.values()) count.set(a, (count.get(a) ?? 0) + 1);
  const fav = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  return (
    <>
      <div className="hero">
        <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
        <Avatar name={player.display_name} url={avatarUrl(player.avatar_path)} size={88} className={`big ${player.founder ? "gold" : ""}`} />
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>{isMe ? "Tu perfil" : "Perfil de jugador"}</p>
          <h1 style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            {player.display_name} {player.founder && <span className="founder">🏅 Fundador</span>}
          </h1>
          {titleText(player.title) && <p className="ptitle">{titleText(player.title)}</p>}
          <p className="note" style={{ margin: "6px 0 0" }}>
            {player.tcg_live_user ? <>TCG Live: <b>{player.tcg_live_user}</b> · </> : null}
            {player.profile_id ? "Con cuenta" : "Sin cuenta todavía"}
            {fav ? <> · Juega más con <b>{fav}</b></> : null}
          </p>
        </div>
        </div>
        <div className="row">
          {isMe && <Link className="btn" href="/perfil">Editar perfil</Link>}
          {user?.isStaff && <FounderButton playerId={id} founder={player.founder} />}
        </div>
      </div>

      {isMe && <PushToggle />}

      <div className="stats">
        <div className="stat"><b>{events.length}</b><span>Fechas jugadas</span></div>
        <div className="stat"><b>{total.wins}-{total.losses}-{total.ties}</b><span>Victorias, derrotas y empates</span></div>
        <div className="stat"><b>{Math.round(winRate(total) * 100)}%</b><span>Partidas ganadas{byes ? ` (${byes} bye${byes > 1 ? "s" : ""})` : ""}</span></div>
        <div className="stat"><b>{top8}</b><span>Veces en el top 8</span></div>
        <div className="stat"><b>{best ? `${best}°` : "-"}</b><span>{wins ? `Mejor puesto, ${wins} fecha${wins > 1 ? "s" : ""} ganada${wins > 1 ? "s" : ""}` : "Mejor puesto"}</span></div>
      </div>

      <section className="card">
        <h3>Insignias <span className="note">{earned} de {totalBadges}</span></h3>
        <ul className="badges">
          {badges.map((b, i) => (
            <li key={b.id} className={`${b.earned ? "on" : ""} ${b.id === "fundador" ? "founder-badge" : ""}`} style={{ animationDelay: `${i * 40}ms` }} title={b.detail}>
              <span className="bi" aria-hidden="true">{b.icon}</span>
              <span>
                <b>{b.name}</b>
                <br />
                <span className="note">{b.earned ? b.detail : b.progress ?? b.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid">
        <section className="card" style={{ margin: 0 }}>
          <h3>Historial de fechas</h3>
          {events.length ? (
            <div className="scroll">
              <table>
                <thead><tr><th>Fecha</th><th>Liga</th><th>Mazo</th><th className="n">Puesto</th></tr></thead>
                <tbody>
                  {events.map((e) => {
                    const rec = playerRecord(matches.filter((m) => m.eventId === e.event_id), id).total;
                    return (
                      <tr key={e.event_id}>
                        <td>{fmtDateShort(e.events.starts_at)}<div className="note">F{e.events.number} · {rec.wins}-{rec.losses}-{rec.ties}</div></td>
                        <td><Link href={`/ligas/${e.events.leagues.id}`}>{e.events.leagues.name}</Link> <LeagueTag kind={e.events.leagues.kind} /></td>
                        <td>{deckOf.get(e.event_id) ?? <span className="note">-</span>}</td>
                        <td className="n">
                          {e.final_rank ? <span className={`pos ${e.final_rank <= 3 ? "podium" : ""}`}>{e.final_rank}</span> : e.dropped ? <span className="note">Drop</span> : <span className="note">{e.events.status === "finished" ? "-" : "En juego"}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty">Todavía no jugó ninguna fecha.</p>
          )}
        </section>
        <section className="card" style={{ margin: 0 }}>
          <h3>Rivales frecuentes</h3>
          {opponents.length ? (
            <table>
              <thead><tr><th>Rival</th><th className="n">Partidas</th><th className="n">V-D-E</th></tr></thead>
              <tbody>
                {opponents.slice(0, 8).map((o) => (
                  <tr key={o.id}>
                    <td><PlayerLink id={o.id} name={oppName.get(o.id) ?? "Jugador"} /></td>
                    <td className="n">{o.games}</td>
                    <td className="n"><span className={`pill ${o.wins > o.losses ? "ok" : o.wins < o.losses ? "bad" : "wait"}`}>{o.wins}-{o.losses}-{o.ties}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="empty">Sin partidas confirmadas todavía.</p>
          )}
        </section>
      </div>
    </>
  );
}
