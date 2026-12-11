import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getEventSnapshot } from "@/lib/data";
import { TvBoard } from "./TvBoard";

export default function TvPage({ params }: PageProps<"/tv/[eventId]">) {
  return (
    <Suspense fallback={<p className="empty">Cargando…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("id, number, total_rounds, leagues(name, kind)")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev) notFound();
  const snap = await getEventSnapshot(eventId);
  const league = ev.leagues as unknown as { name: string; kind: "local" | "live" };
  return (
    <TvBoard
      title={`${league.name} · Fecha ${ev.number}`}
      kind={league.kind}
      eventId={eventId}
      total={ev.total_rounds}
      initial={{
        players: snap.players.map((p) => ({ id: p.id, display_name: p.display_name, tcg_live_user: p.tcg_live_user, dropped: p.dropped, checked_in: p.checked_in })),
        rounds: snap.rounds,
        matches: snap.matches,
      }}
    />
  );
}
