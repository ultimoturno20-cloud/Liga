"use client";
import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { PlayerLink } from "@/components/PlayerLink";
import { matchStatus, useCountdown, useEventLive, type LiveSnapshot } from "@/components/useEventLive";
import { standings, type Result } from "@/lib/swiss";
import type { EventRow, LeagueKind, Match } from "@/lib/types";
import { reportResult } from "../../actions";

export function LiveEvent(props: {
  head: ReactNode;
  league: { id: string; kind: LeagueKind; bestOf: number };
  event: EventRow;
  me: string | null;
  isStaff: boolean;
  initial: LiveSnapshot;
}) {
  const { head, league, event, me, isStaff } = props;
  const live = useEventLive(event.id, props.initial);
  const name = new Map(live.players.map((p) => [p.id, p.display_name]));
  const tcg = new Map(live.players.map((p) => [p.id, p.tcg_live_user]));
  const round = live.rounds.at(-1);
  const roundMatches = live.matches
    .filter((m) => m.round_id === round?.id)
    .sort((a, b) => (a.table_number ?? 999) - (b.table_number ?? 999));
  const timer = useCountdown(round?.ends_at);
  const roundNo = new Map(live.rounds.map((r) => [r.id, r.number]));
  const table = standings(
    live.players.map((p) => ({ id: p.id, name: p.display_name, dropped: p.dropped })),
    live.matches.map((m) => ({
      round: roundNo.get(m.round_id) ?? 0,
      table: m.table_number,
      p1: m.player1_id,
      p2: m.player2_id,
      result: m.player2_id === null ? null : m.confirmed ? m.result : null,
    })),
  );
  const rec = new Map(table.map((r) => [r.id, r]));
  const done = roundMatches.filter((m) => m.confirmed || m.player2_id === null).length;
  const mine = me ? roundMatches.find((m) => m.player1_id === me || m.player2_id === me) : undefined;

  return (
    <>
      <div className="hero">
        <div>
          {head}
          {round && (
            <h2 style={{ marginTop: 6 }}>
              Ronda {round.number}
              {event.total_rounds ? ` de ${event.total_rounds}` : ""}{" "}
              <span className="note">· {live.players.length} jugadores · mejor de {league.bestOf}</span>
            </h2>
          )}
        </div>
        {round && event.status === "running" && (
          <div style={{ textAlign: "right" }}>
            <div className={`timer ${timer.low ? "low" : ""}`}>{timer.text}</div>
            <div className="note">tiempo restante</div>
          </div>
        )}
      </div>

      {!round ? (
        <section className="card">
          <h3>{event.status === "finished" ? "La fecha terminó" : "La ronda 1 todavía no empezó"}</h3>
          <p className="note">
            {live.players.filter((p) => p.checked_in).length} jugadores con check-in. Los emparejamientos aparecen acá
            apenas el organizador los publique.
          </p>
        </section>
      ) : (
        <div className="grid">
          <div>
            {isStaff ? (
              <div className="me">
                <h2>{done} de {roundMatches.length} mesas terminadas</h2>
                <Link className="btn pri" href={`/panel/fechas/${event.id}`}>Ir al panel de la fecha</Link>
              </div>
            ) : mine ? (
              <MyMatch match={mine} me={me!} name={name} tcg={tcg} rec={rec} kind={league.kind} />
            ) : (
              <div className="me">
                <h2>No estás en esta ronda</h2>
                <p className="note" style={{ color: "#bdbdc6" }}>Si estás jugando, pedile al organizador que te agregue.</p>
              </div>
            )}
            {me && !isStaff && <MyHistory me={me} matches={live.matches} roundNo={roundNo} name={name} current={round.id} />}
          </div>
          <section className="card" style={{ margin: 0 }}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
              <h3>Emparejamientos</h3>
              <span className="note">{done} de {roundMatches.length} mesas terminadas</span>
            </div>
            <div className="bar" style={{ width: `${roundMatches.length ? Math.round((done / roundMatches.length) * 100) : 0}%`, margin: "10px 0 6px" }} />
            <table className="stack">
              <thead>
                <tr><th>Mesa</th><th>Jugador 1</th><th>Jugador 2</th><th>Estado</th></tr>
              </thead>
              <tbody>
                {roundMatches.map((m) => {
                  const [c, t] = matchStatus(m);
                  const flash = live.changed.has(m.id);
                  return (
                    <tr key={m.id + (flash ? "-f" : "")} className={`${m.player1_id === me || m.player2_id === me ? "mine" : ""} ${flash ? "flash" : ""}`}>
                      <td data-l="Mesa">{m.table_number ?? "-"}</td>
                      <td data-l="Jugador 1"><PlayerLink id={m.player1_id} name={name.get(m.player1_id) ?? ""} /> <span className="note">{rec.get(m.player1_id)?.points ?? 0} pts</span></td>
                      <td data-l="Jugador 2">{m.player2_id ? <><PlayerLink id={m.player2_id} name={name.get(m.player2_id) ?? ""} /> <span className="note">{rec.get(m.player2_id)?.points ?? 0} pts</span></> : "Bye"}</td>
                      <td data-l="Estado"><span className={`pill ${c} ${flash ? "new" : ""}`}>{t}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="note">Se actualiza solo cuando alguien reporta.</p>
          </section>
        </div>
      )}
    </>
  );
}

function MyMatch({ match, me, name, tcg, rec, kind }: {
  match: Match;
  me: string;
  name: Map<string, string>;
  tcg: Map<string, string | null>;
  rec: Map<string, { wins: number; losses: number; ties: number }>;
  kind: LeagueKind;
}) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  if (match.player2_id === null)
    return (
      <div className="me">
        <h2>Tenés bye esta ronda</h2>
        <div className="st">Sumás una victoria. Esperá la próxima ronda.</div>
      </div>
    );
  const iAmP1 = match.player1_id === me;
  const opp = iAmP1 ? match.player2_id : match.player1_id;
  const myReport = iAmP1 ? match.report1 : match.report2;
  const [cls, status] = matchStatus(match);
  const r = (id: string) => {
    const x = rec.get(id);
    return x ? `${x.wins}-${x.losses}-${x.ties}` : "0-0-0";
  };
  const send = (outcome: "W" | "T" | "L") => {
    const res: Result = outcome === "T" ? "tie" : (outcome === "W") === iAmP1 ? "p1" : "p2";
    setErr(null);
    start(async () => {
      const out = await reportResult(match.id, res);
      if (out?.error) setErr(out.error);
    });
  };
  const said = (v: Result | null) => (v === "tie" ? "Empate" : (v === "p1") === iAmP1 ? "Gané" : "Perdí");

  return (
    <div className="me" aria-live="polite">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <span className="mesa">Mesa {match.table_number}</span>
        <span className={`pill ${cls}`}>{status}</span>
      </div>
      <div className="vs">
        <div><b>{name.get(me)}</b><small>Vos · {r(me)}</small></div>
        <div className="x">VS</div>
        <div>
          <b>{name.get(opp)}</b>
          <small>{r(opp)}{kind === "live" && tcg.get(opp) ? ` · TCG Live: ${tcg.get(opp)}` : ""}</small>
        </div>
      </div>
      {match.confirmed ? (
        <div className="st">Resultado confirmado: {said(match.result)}.</div>
      ) : myReport ? (
        <div className="st">
          Reportaste: <b>{said(myReport)}</b>.{" "}
          {status === "Falta 1 reporte" ? "Esperando el reporte de tu rival." : status === "No coinciden" ? "Los reportes no coinciden: el organizador lo revisa." : "Esperando que el organizador confirme."}
        </div>
      ) : (
        <div>
          <h3 style={{ marginBottom: 10 }}>Reportá tu resultado</h3>
          <div className="row">
            <button className="pri" disabled={pending} onClick={() => send("W")}>Gané</button>
            <button disabled={pending} onClick={() => send("T")}>Empate</button>
            <button disabled={pending} onClick={() => send("L")}>Perdí</button>
          </div>
        </div>
      )}
      {myReport && !match.confirmed && (
        <div className="row">
          {(["W", "T", "L"] as const).map((o) => (
            <button key={o} disabled={pending} onClick={() => send(o)}>Corregir: {o === "W" ? "Gané" : o === "T" ? "Empate" : "Perdí"}</button>
          ))}
        </div>
      )}
      {err && <p className="err">{err}</p>}
    </div>
  );
}

function MyHistory({ me, matches, roundNo, name, current }: {
  me: string;
  matches: Match[];
  roundNo: Map<string, number>;
  name: Map<string, string>;
  current: string;
}) {
  const mine = matches
    .filter((m) => m.round_id !== current && (m.player1_id === me || m.player2_id === me))
    .sort((a, b) => (roundNo.get(a.round_id) ?? 0) - (roundNo.get(b.round_id) ?? 0));
  if (!mine.length) return null;
  return (
    <section className="card" style={{ marginTop: 20 }}>
      <h3>Tu fecha hasta ahora</h3>
      <table>
        <thead><tr><th>Ronda</th><th>Rival</th><th>Resultado</th></tr></thead>
        <tbody>
          {mine.map((m) => {
            const opp = m.player1_id === me ? m.player2_id : m.player1_id;
            const won = m.player2_id === null || (m.result !== "tie" && (m.result === "p1") === (m.player1_id === me));
            const label = m.player2_id === null ? "Bye" : m.result === "tie" ? "Empate" : won ? "Victoria" : "Derrota";
            return (
              <tr key={m.id}>
                <td>{roundNo.get(m.round_id)}</td>
                <td>{opp ? <PlayerLink id={opp} name={name.get(opp) ?? ""} /> : "-"}</td>
                <td><span className={`pill ${m.result === "tie" ? "wait" : won ? "ok" : "bad"}`}>{m.confirmed || !m.player2_id ? label : "A confirmar"}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
