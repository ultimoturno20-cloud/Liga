import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LeagueTag } from "@/components/LeagueTag";
import { getCurrentUser, getEventSnapshot, getLeague, getLeagueEvents, pickCurrentEvent } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { LiveEvent } from "./LiveEvent";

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
        {event ? `Fecha ${event.number} · ${fmtDate(event.starts_at)}` : "Sin fechas programadas"}
      </p>
      <h1 style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        {league.name} <LeagueTag kind={league.kind} />
      </h1>
    </div>
  );
  if (!event) return <div className="hero">{head}</div>;

  const snap = await getEventSnapshot(event.id);
  return (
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
  );
}
