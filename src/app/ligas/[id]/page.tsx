import { notFound } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { LeagueTag } from "@/components/LeagueTag";
import { ClaimHint } from "@/components/ClaimHint";
import { PushToggle } from "@/components/PushToggle";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, getEventRegistration, getEventSnapshot, getLeague, getLeagueEvents, pickCurrentEvent } from "@/lib/data";
import { fmtDate, fmtTime } from "@/lib/format";
import { DeckForm } from "./DeckForm";
import { LiveEvent } from "./LiveEvent";
import { Registration } from "./Registration";
import { ShareTop8 } from "./ShareTop8";

export default function LeaguePage({ params }: PageProps<"/ligas/[id]">) {
  return (
    <Suspense fallback={<p className="empty">Cargando la fecha…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = await getLeague(id);
  if (!league) notFound();
  const [events, user] = await Promise.all([getLeagueEvents(id), getCurrentUser()]);
  const event = pickCurrentEvent(events);

  const head = (
    <div>
      <p className="note" style={{ margin: "0 0 6px" }}>
        {event ? `Fecha ${event.number} · ${fmtDate(event.starts_at)} · ${fmtTime(event.starts_at)} hs` : "Sin fechas programadas"}
      </p>
      <h1 style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        {league.name} <LeagueTag kind={league.kind} />
      </h1>
      {league.description && <p className="note" style={{ margin: "6px 0 0" }}>{league.description}</p>}
    </div>
  );
  const lastFinished = events.filter((e) => e.status === "finished").at(-1);
  const links = (
    <div className="links">
      <Link className="btn" href={`/ligas/${league.id}/tabla`}>Tabla de la liga</Link>
      <Link className="btn" href={`/ligas/${league.id}/mazos`}>Mazos más jugados</Link>
      {lastFinished && <ShareTop8 eventId={lastFinished.id} title={`${league.name}, fecha ${lastFinished.number}`} />}
    </div>
  );
  if (!event) return <><div className="hero">{head}</div>{links}</>;

  const signupsOpen = event.status === "scheduled" || event.status === "checkin";
  const [snap, reg] = await Promise.all([
    getEventSnapshot(event.id),
    signupsOpen ? getEventRegistration(event, league, user?.playerId ?? null) : Promise.resolve(null),
  ]);
  const meIn = user?.playerId && event.status !== "finished" && snap.players.some((p) => p.id === user.playerId && !p.dropped);
  let deck: { archetype: string; list: string | null } | null = null;
  let suggestions: string[] = [];
  if (meIn) {
    const supabase = await createClient();
    const [{ data: mine }, { data: known }] = await Promise.all([
      supabase.from("decklists").select("archetype, list").eq("event_id", event.id).eq("player_id", user!.playerId!).maybeSingle(),
      supabase.from("decklists").select("archetype").limit(500),
    ]);
    deck = mine;
    suggestions = [...new Set((known ?? []).map((k) => k.archetype as string))].sort();
  }
  return (
    <>
    <LiveEvent
      head={head}
      league={{ id: league.id, kind: league.kind, bestOf: league.best_of }}
      event={event}
      me={user?.playerId ?? null}
      isStaff={!!user?.isStaff}
      initial={{
        players: snap.players.map((p) => ({
          id: p.id,
          display_name: p.display_name,
          tcg_live_user: p.tcg_live_user,
          dropped: p.dropped,
          checked_in: p.checked_in,
        })),
        rounds: snap.rounds,
        matches: snap.matches,
      }}
    />
    {!user && snap.players.some((p) => !p.profile_id) && <ClaimHint />}
    {reg && (
      <Registration
        eventId={event.id}
        leagueId={league.id}
        number={event.number}
        me={user?.playerId ?? null}
        isStaff={!!user?.isStaff}
        checkedIn={!!user?.playerId && snap.players.some((p) => p.id === user.playerId && p.checked_in)}
        reg={reg}
      />
    )}
    {meIn && (
      <section className="card" style={{ marginTop: 20 }}>
        <h3>Tu mazo para la fecha {event.number}</h3>
        <p className="note">Solo lo ven vos y el organizador hasta que termine la fecha. Después aparece en las estadísticas de mazos.</p>
        <DeckForm eventId={event.id} archetype={deck?.archetype ?? ""} list={deck?.list ?? ""} suggestions={suggestions} />
      </section>
    )}
    {user && <PushToggle />}
    {links}
    </>
  );
}
