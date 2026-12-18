import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LeagueTag } from "@/components/LeagueTag";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, getLeagues } from "@/lib/data";
import { fmtDate, fmtDateShort, fmtTime } from "@/lib/format";
import type { League } from "@/lib/types";
import { JoinButton } from "./JoinButton";

export const metadata: Metadata = { title: "Ligas" };

export default function LigasPage() {
  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>Todas las ligas de Ultimo Turno</p>
          <h1>Ligas</h1>
        </div>
      </div>
      <Suspense fallback={<p className="empty">Cargando ligas…</p>}>
        <LeagueSections />
      </Suspense>
    </>
  );
}

async function LeagueSections() {
  const [leagues, user] = await Promise.all([getLeagues(), getCurrentUser()]);
  if (!leagues.length) {
    return <p className="empty">Todavía no hay ligas cargadas.{user?.isStaff && <> Creá la primera desde el <Link href="/panel">Panel</Link>.</>}</p>;
  }
  const supabase = await createClient();
  const ids = leagues.map((l) => l.id);
  const [{ data: events }, { data: members }] = await Promise.all([
    supabase.from("events").select("id, league_id, number, starts_at, status").in("league_id", ids).order("number"),
    supabase.from("league_members").select("league_id, player_id").in("league_id", ids),
  ]);
  const evs = events ?? [];
  const mem = members ?? [];
  const count = (id: string) => mem.filter((m) => m.league_id === id).length;
  const joined = (id: string) => !!user?.playerId && mem.some((m) => m.league_id === id && m.player_id === user.playerId);
  // Una liga "próxima" con una fecha en check-in o en juego ya está en curso, aunque nadie le haya cambiado el estado.
  const isLive = (id: string) => evs.some((e) => e.league_id === id && (e.status === "running" || e.status === "checkin"));
  const statusOf = (l: League): League["status"] => (l.status === "upcoming" && isLive(l.id) ? "active" : l.status);
  const by = (s: League["status"]) => leagues.filter((l) => statusOf(l) === s);

  const card = (l: League) => {
    const le = evs.filter((e) => e.league_id === l.id);
    // Una liga terminada no se muestra "en juego" aunque le haya quedado una fecha abierta.
    const live = l.status === "finished" ? undefined : le.find((e) => e.status === "running" || e.status === "checkin");
    const next = le.find((e) => e.status === "scheduled");
    const st = statusOf(l);
    return (
      <article key={l.id} className={`lc ${live ? "now" : ""}`}>
        {live && (
          <p className="note" style={{ margin: 0 }}>
            <span className="live-dot" />
            {live.status === "running" ? `Fecha ${live.number} en juego` : `Check-in abierto, fecha ${live.number}`}
          </p>
        )}
        <h3>
          {l.name} <LeagueTag kind={l.kind} />
        </h3>
        <dl>
          {st === "upcoming" && <><dt>Empieza</dt><dd>{fmtDate(l.starts_on)}</dd></>}
          {l.status === "finished" && <><dt>Jugada</dt><dd>{fmtDateShort(l.starts_on)} al {fmtDateShort(l.ends_on)}</dd></>}
          {st === "active" && next && <><dt>Próxima</dt><dd>Fecha {next.number}, {fmtDate(next.starts_at)} · {fmtTime(next.starts_at)} hs</dd></>}
          <dt>Formato</dt>
          <dd>{l.format} · mejor de {l.best_of}{l.top_cut ? ` · top ${l.top_cut}` : ""}</dd>
          <dt>Fechas</dt>
          <dd>{le.length}</dd>
          <dt>Inscriptos</dt>
          <dd>{count(l.id)}{l.capacity ? ` de ${l.capacity}` : ""}</dd>
        </dl>
        <div className="row">
          <Link className={`btn ${live ? "pri" : ""}`} href={`/ligas/${l.id}`}>{live ? "Ver en vivo" : "Ver liga"}</Link>
          {st !== "upcoming" && <Link className="btn" href={`/ligas/${l.id}/tabla`}>Tabla</Link>}
          {l.status !== "finished" && user && !user.isStaff && <JoinButton leagueId={l.id} joined={joined(l.id)} />}
          {user?.isStaff && <Link className="btn" href={`/panel/ligas/${l.id}`}>Gestionar</Link>}
        </div>
      </article>
    );
  };

  return (
    <>
      {[
        ["En curso", by("active")],
        ["Próximas", by("upcoming")],
        ["Anteriores", by("finished")],
      ].map(([title, list]) =>
        (list as League[]).length ? (
          <section key={title as string}>
            <h2>{title as string}</h2>
            <div className="lcards">{(list as League[]).map(card)}</div>
          </section>
        ) : null,
      )}
    </>
  );
}
