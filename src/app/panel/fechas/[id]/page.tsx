import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LeagueTag } from "@/components/LeagueTag";
import { createClient } from "@/lib/supabase/server";
import { getEventSnapshot, requireStaff } from "@/lib/data";
import { defaultTag, flyerDate } from "@/lib/flyer";
import { fmtDate } from "@/lib/format";
import type { EventRow, League } from "@/lib/types";
import { EventControl } from "./EventControl";
import { FlyerMaker } from "./FlyerMaker";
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
  const [snap, { data: all }, { data: decks }, { data: regRows }] = await Promise.all([
    getEventSnapshot(id),
    supabase.from("players").select("id, display_name").order("display_name"),
    supabase.from("decklists").select("player_id, archetype").eq("event_id", id),
    supabase
      .from("event_registrations")
      .select("player_id, status, payment, paid, paid_amount, transfer_ref, created_at, players(display_name)")
      .eq("event_id", id)
      .order("created_at"),
  ]);
  const regs: AdminRegistration[] = ((regRows ?? []) as unknown as (Omit<AdminRegistration, "display_name"> & { players: { display_name: string } })[])
    .map(({ players, ...r }) => ({ ...r, display_name: players.display_name }));
  const deckOf = new Map((decks ?? []).map((d) => [d.player_id, d.archetype as string]));
  const deckCount = new Map<string, number>();
  for (const a of deckOf.values()) deckCount.set(a, (deckCount.get(a) ?? 0) + 1);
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
          <Link className="btn" href={`/tv/${id}`} target="_blank">Pantalla para TV</Link>
          {event.status !== "finished" && <a className="btn" href="#flyer">Flyer para Instagram</a>}
          {event.status === "finished" && <a className="btn pri" href={`/compartir/${id}/top8`} target="_blank">Imagen del top 8</a>}
        </div>
      </div>
      <EventControl
        event={{ id, status: event.status, total_rounds: event.total_rounds, checkin_code: event.checkin_code, ends: null, tom: (event as { tom_sanction_id?: string | null }).tom_sanction_id ?? null }}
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
      <section className="card" style={{ marginTop: 20 }}>
        <h3>Mazos cargados ({deckOf.size} de {snap.players.length})</h3>
        <p className="note">Los jugadores cargan su mazo desde la página de la liga. Se publican cuando cerrás la fecha.</p>
        {deckOf.size ? (
          <div className="row">
            {[...deckCount.entries()].sort((a, b) => b[1] - a[1]).map(([a, n]) => (
              <span key={a} className="pill">{a} · {n}</span>
            ))}
          </div>
        ) : <p className="empty">Nadie cargó su mazo todavía.</p>}
      </section>
      {event.status !== "finished" && (
        <section className="card" id="flyer" style={{ marginTop: 20 }}>
          <h3>Flyer para Instagram</h3>
          <FlyerMaker eventId={id} defaultTag={defaultTag(flyerDate(event.starts_at).weekday)} fee={event.entry_fee ?? 0} />
        </section>
      )}
    </>
  );
}
