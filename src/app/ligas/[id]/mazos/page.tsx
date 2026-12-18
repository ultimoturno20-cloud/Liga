import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DeckView } from "@/components/DeckView";
import { LeagueTag } from "@/components/LeagueTag";
import { PlayerLink } from "@/components/PlayerLink";
import { createClient } from "@/lib/supabase/server";
import { getEventsMatches, getLeague, getLeagueEvents } from "@/lib/data";
import { fmtDateShort } from "@/lib/format";
import { archetypeStats } from "@/lib/stats";

export const metadata: Metadata = { title: "Mazos" };

export default function MazosPage({ params, searchParams }: PageProps<"/ligas/[id]/mazos">) {
  return (
    <Suspense fallback={<p className="empty">Cargando mazos…</p>}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

type DeckRow = { event_id: string; player_id: string; archetype: string; list: string | null; players: { display_name: string } };

async function Content({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const league = await getLeague(id);
  if (!league) notFound();
  const events = (await getLeagueEvents(id)).filter((e) => e.status === "finished");
  const ids = events.map((e) => e.id);
  const supabase = await createClient();
  const [{ data: decks }, { data: ranks }, matches] = ids.length
    ? await Promise.all([
        supabase.from("decklists").select("event_id, player_id, archetype, list, players(display_name)").in("event_id", ids),
        supabase.from("event_players").select("event_id, player_id, final_rank").in("event_id", ids),
        getEventsMatches(ids),
      ])
    : [{ data: [] }, { data: [] }, []];
  const rows = (decks ?? []) as unknown as DeckRow[];
  const rankOf = new Map((ranks ?? []).map((r) => [`${r.event_id}:${r.player_id}`, r.final_rank as number | null]));
  const stats = archetypeStats(
    rows.map((d) => ({ eventId: d.event_id, playerId: d.player_id, archetype: d.archetype, rank: rankOf.get(`${d.event_id}:${d.player_id}`) ?? null })),
    matches,
  );
  const max = stats[0]?.decks || 1;
  // ?fecha=3 muestra las listas de esa fecha; sin nada, la última terminada.
  const wanted = Number(sp.fecha);
  const last = events.find((e) => e.number === wanted) ?? events.at(-1);
  const lastDecks = last
    ? rows
        .filter((d) => d.event_id === last.id)
        .map((d) => ({ ...d, rank: rankOf.get(`${d.event_id}:${d.player_id}`) ?? 999 }))
        .sort((a, b) => a.rank - b.rank)
    : [];

  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>Mazos de la liga</p>
          <h1 style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            {league.name} <LeagueTag kind={league.kind} />
          </h1>
          {stats[0] && <h2 style={{ marginTop: 6 }}>{stats[0].name} es el más jugado, con {Math.round(stats[0].share * 100)}% de las listas</h2>}
        </div>
      </div>
      <div className="grid">
        <section className="card" style={{ margin: 0 }}>
          <h3>Ranking de arquetipos</h3>
          <p className="note">
            {rows.length} listas en {events.length} fecha{events.length === 1 ? "" : "s"} terminada{events.length === 1 ? "" : "s"}. Las
            listas se publican cuando termina cada fecha.
          </p>
          {stats.length ? (
            <div className="scroll">
              <table>
                <thead><tr><th>Mazo</th><th className="n">Uso</th><th className="n">Top 8</th><th className="n">Ganó</th><th className="n">V-D-E</th><th className="n">% vict.</th></tr></thead>
                <tbody>
                  {stats.map((s) => (
                    <tr key={s.name}>
                      <td>
                        <b>{s.name}</b>
                        <div className="bar" style={{ width: `${Math.round((s.decks / max) * 100)}%`, height: 6, marginTop: 4, opacity: 0.8 }} />
                      </td>
                      <td className="n">{s.decks} <span className="note">({Math.round(s.share * 100)}%)</span></td>
                      <td className="n">{s.top8}</td>
                      <td className="n">{s.wins1st || "-"}</td>
                      <td className="n">{s.wins}-{s.losses}-{s.ties}</td>
                      <td className="n">{s.wins + s.losses + s.ties ? `${Math.round(s.winRate * 100)}%` : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty">Todavía no hay listas de fechas terminadas.</p>
          )}
        </section>
        {last && (
          <section className="card" style={{ margin: 0 }}>
            <h3>Listas · Fecha {last.number} · {fmtDateShort(last.starts_at)}</h3>
            {events.length > 1 && (
              <nav className="fechas" aria-label="Elegir fecha">
                {[...events].reverse().map((e) => (
                  <Link key={e.id} href={`/ligas/${league.id}/mazos?fecha=${e.number}`} aria-current={e.id === last.id ? "page" : undefined} scroll={false}>
                    Fecha {e.number}
                  </Link>
                ))}
              </nav>
            )}
            {lastDecks.length ? (
              <ul className="decks">
                {lastDecks.map((d) => (
                  <li key={d.player_id}>
                    <details>
                      <summary>
                        <span className={`pos ${d.rank <= 3 ? "podium" : ""}`}>{d.rank < 999 ? d.rank : "-"}</span>
                        <span><b>{d.archetype}</b><br /><span className="note"><PlayerLink id={d.player_id} name={d.players.display_name} /></span></span>
                      </summary>
                      {d.list ? <DeckView list={d.list} /> : <p className="note">No cargó la lista completa.</p>}
                    </details>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty">Nadie cargó su mazo en esta fecha.</p>
            )}
          </section>
        )}
      </div>
    </>
  );
}
