"use client";
import { LeagueTag } from "@/components/LeagueTag";
import { matchStatus, useCountdown, useEventLive, type LiveSnapshot } from "@/components/useEventLive";
import type { LeagueKind } from "@/lib/types";

// Pantalla para la TV del local: emparejamientos por orden alfabético y reloj grande.
export function TvBoard({ title, kind, eventId, total, initial }: {
  title: string;
  kind: LeagueKind;
  eventId: string;
  total: number | null;
  initial: LiveSnapshot;
}) {
  const live = useEventLive(eventId, initial);
  const round = live.rounds.at(-1);
  const timer = useCountdown(round?.ends_at);
  const name = new Map(live.players.map((p) => [p.id, p.display_name]));
  const rows = live.matches
    .filter((m) => m.round_id === round?.id)
    .flatMap((m) => [
      { who: m.player1_id, vs: m.player2_id, table: m.table_number, m },
      ...(m.player2_id ? [{ who: m.player2_id, vs: m.player1_id, table: m.table_number, m }] : []),
    ])
    .sort((a, b) => (name.get(a.who) ?? "").localeCompare(name.get(b.who) ?? "", "es"));

  return (
    <div className="tv">
      <div className="hero">
        <div>
          <p className="note" style={{ margin: 0, fontSize: 18 }}>{title} <LeagueTag kind={kind} /></p>
          <h1>{round ? `Ronda ${round.number}${total ? ` de ${total}` : ""}` : "Esperando la ronda 1"}</h1>
        </div>
        {round && <div className={`timer ${timer.low ? "low" : ""}`}>{timer.text}</div>}
      </div>
      <section className="card">
        <table>
          <thead><tr><th>Jugador</th><th className="n">Mesa</th><th>Rival</th><th>Estado</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const [c, t] = matchStatus(r.m);
              return (
                <tr key={r.m.id + r.who} className={live.changed.has(r.m.id) ? "flash" : ""}>
                  <td><b>{name.get(r.who)}</b></td>
                  <td className="n"><span className="mesa">{r.table ?? "-"}</span></td>
                  <td>{r.vs ? name.get(r.vs) : "Bye"}</td>
                  <td><span className={`pill ${c}`}>{t}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
