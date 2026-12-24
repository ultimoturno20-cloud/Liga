import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LeagueTag } from "@/components/LeagueTag";
import { createClient } from "@/lib/supabase/server";
import { getEventSnapshot, requireStaff } from "@/lib/data";
import { playedButOpen } from "@/lib/closeReview";
import { defaultTag, flyerDate } from "@/lib/flyer";
import { fmtDate } from "@/lib/format";
import type { EventRow, League } from "@/lib/types";
import { EventControl } from "./EventControl";
import { FlyerMaker } from "./FlyerMaker";
import { DeckAdmin } from "./DeckAdmin";
import { PrizeEditor } from "./PrizeEditor";
import { RegistrationAdmin, type AdminRegistration } from "./RegistrationAdmin";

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
  const [snap, { data: all }, { data: decks }, { data: regRows }, { data: names }] = await Promise.all([
    getEventSnapshot(id),
    supabase.from("players").select("id, display_name").order("display_name"),
    supabase.from("decklists").select("player_id, archetype, list").eq("event_id", id),
    supabase
      .from("event_registrations")
      .select("player_id, status, payment, paid, paid_amount, transfer_ref, created_at, players(display_name)")
      .eq("event_id", id)
      .order("created_at"),
    supabase.from("decklists").select("archetype").limit(500),
  ]);
  const regs: AdminRegistration[] = ((regRows ?? []) as unknown as (Omit<AdminRegistration, "display_name"> & { players: { display_name: string } })[])
    .map(({ players, ...r }) => ({ ...r, display_name: players.display_name }));
  const suggestions = [...new Set((names ?? []).map((d) => d.archetype as string))].sort();
  const stale = playedButOpen({
    status: event.status,
    startsAt: event.starts_at,
    totalRounds: event.total_rounds,
    rounds: snap.rounds.length,
    pending: snap.matches.filter((m) => m.player2_id && !m.confirmed).length,
  });
  // Para proponer los créditos: los que llegaron o, antes del check-in, los inscriptos.
  const playing = snap.players.filter((p) => p.checked_in).length || snap.players.length || regs.filter((r) => r.status === "registered").length;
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
        <div className="row">
          {(event.entry_fee ?? 0) > 0 && <Link className="btn" href={`/panel/fechas/${id}/pagos`}>Pagos</Link>}
          <Link className="btn" href={`/tv/${id}`} target="_blank">Pantalla para TV</Link>
          {event.status !== "finished" && <a className="btn" href="#flyer">Flyer para Instagram</a>}
          {event.status === "finished" && <a className="btn pri" href={`/compartir/${id}/top8`} target="_blank">Imagen del top 8</a>}
        </div>
      </div>
      <EventControl
        event={{ id, status: event.status, total_rounds: event.total_rounds, checkin_code: event.checkin_code, stale, ends: null, tom: (event as { tom_sanction_id?: string | null }).tom_sanction_id ?? null }}
        allPlayers={all ?? []}
        initial={{
          players: snap.players.map((p) => ({ id: p.id, display_name: p.display_name, tcg_live_user: p.tcg_live_user, dropped: p.dropped, checked_in: p.checked_in })),
          rounds: snap.rounds,
          matches: snap.matches,
        }}
      />
      {(event.status !== "finished" || regs.length > 0) && (
        <RegistrationAdmin
          eventId={id}
          status={event.status}
          capacity={event.capacity ?? null}
          leagueCapacity={event.leagues.capacity}
          fee={event.entry_fee ?? 0}
          open={event.registration_open ?? true}
          regs={regs}
          checkedIn={snap.players.filter((p) => p.checked_in).map((p) => p.id)}
        />
      )}
      {event.status !== "finished" && (
        <PrizeEditor
          eventId={id}
          own={event.credit_prizes ?? null}
          league={event.leagues.credit_prizes ?? []}
          players={playing}
          fee={event.entry_fee ?? 0}
        />
      )}
      <DeckAdmin
        eventId={id}
        finished={event.status === "finished"}
        players={snap.players.map((p) => ({ id: p.id, display_name: p.display_name, rank: p.final_rank }))}
        decks={(decks ?? []) as { player_id: string; archetype: string; list: string | null }[]}
        suggestions={suggestions}
      />
      {event.status !== "finished" && (
        <section className="card" id="flyer" style={{ marginTop: 20 }}>
          <h3>Flyer para Instagram</h3>
          <FlyerMaker eventId={id} defaultTag={defaultTag(flyerDate(event.starts_at).weekday)} fee={event.entry_fee ?? 0} />
        </section>
      )}
    </>
  );
}
