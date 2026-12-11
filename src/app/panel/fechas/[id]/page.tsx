import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LeagueTag } from "@/components/LeagueTag";
import { createClient } from "@/lib/supabase/server";
import { getEventSnapshot, requireStaff } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import type { EventRow, League } from "@/lib/types";
import { EventControl } from "./EventControl";

export default function EventPanelPage({ params }: PageProps<"/panel/fechas/[id]">) {
  return (
    <Suspense fallback={<p className="empty">Cargando fecha…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("events").select("*, leagues(*)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const event = data as EventRow & { checkin_code: string; leagues: League };
  const [snap, { data: all }] = await Promise.all([
    getEventSnapshot(id),
    supabase.from("players").select("id, display_name").order("display_name"),
  ]);
  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>
            <Link href={`/panel/ligas/${event.league_id}`}>{event.leagues.name}</Link> · {fmtDate(event.starts_at)}
          </p>
          <h1 style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            Fecha {event.number} <LeagueTag kind={event.leagues.kind} />
          </h1>
        </div>
        <Link className="btn" href={`/tv/${id}`} target="_blank">Pantalla para TV</Link>
      </div>
      <EventControl
        event={{ id, status: event.status, total_rounds: event.total_rounds, checkin_code: event.checkin_code, ends: null }}
        allPlayers={all ?? []}
        initial={{
          players: snap.players.map((p) => ({ id: p.id, display_name: p.display_name, tcg_live_user: p.tcg_live_user, dropped: p.dropped, checked_in: p.checked_in })),
          rounds: snap.rounds,
          matches: snap.matches,
        }}
      />
    </>
  );
}
