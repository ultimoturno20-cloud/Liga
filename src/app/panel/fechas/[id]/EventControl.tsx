"use client";
import QRCode from "qrcode";
import { useEffect, useState, useTransition } from "react";
import { matchStatus, useCountdown, useEventLive, type LiveSnapshot } from "@/components/useEventLive";
import { RESULT_LABEL } from "@/lib/format";
import type { Result } from "@/lib/swiss";
import { parseTdf, type TomTournament } from "@/lib/tom";
import { addPlayer, confirmMatch, generateRound, importTom, setEventStatus, setPlayerFlag } from "../../actions";
import { CloseReview } from "./CloseReview";

const avisos = (n = 0) => (n ? ` (${n} aviso${n === 1 ? "" : "s"} al celular)` : "");

type Ev = { id: string; status: string; total_rounds: number | null; checkin_code: string; stale: boolean; ends: string | null; tom: string | null };

export function EventControl({ event, allPlayers, initial }: {
  event: Ev;
  allPlayers: { id: string; display_name: string }[];
  initial: LiveSnapshot;
}) {
  const live = useEventLive(event.id, initial);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const name = new Map(live.players.map((p) => [p.id, p.display_name]));
  const round = live.rounds.at(-1);
  const timer = useCountdown(round?.ends_at);
  const current = live.matches
    .filter((m) => m.round_id === round?.id)
    .sort((a, b) => (a.table_number ?? 999) - (b.table_number ?? 999));
  const open = current.filter((m) => m.player2_id && !m.confirmed);
  const total = event.total_rounds;
  const lastDone = round && open.length === 0;
  const isLast = !!round && !!total && round.number >= total;
  // Se cierra al terminar la última ronda; si ya pasaron horas, también con menos rondas de las previstas.
  const canClose = event.status !== "finished" && !!round && ((isLast && lastDone) || event.stale);
  const run = (f: () => Promise<{ error?: string } | { ok: boolean } | void>, ok?: string) =>
    start(async () => {
      const r = await f();
      setMsg(r && "error" in r && r.error ? r.error : (ok ?? null));
    });

  return (
    <div className="grid">
      <div>
        <section className="card">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <h3>
              {round ? `Ronda ${round.number}${total ? ` de ${total}` : ""}` : "Antes de empezar"}
              {event.status === "finished" && " · fecha cerrada"}
            </h3>
            {round && event.status === "running" && <span className={`timer ${timer.low ? "low" : ""}`} style={{ fontSize: 32 }}>{timer.text}</span>}
          </div>
          <p className="note">
            {round ? `${current.length - open.length} de ${current.length} mesas terminadas.` : `${live.players.filter((p) => p.checked_in).length} jugadores con check-in.`}
          </p>
          <div className="row">
            {event.status === "scheduled" && (
              <button disabled={pending} onClick={() => start(async () => {
                const r = await setEventStatus(event.id, "checkin");
                setMsg(`Check-in abierto${avisos(r.sent)}`);
              })}>Abrir check-in</button>
            )}
            {event.status !== "finished" && !event.tom && !isLast && (!round || lastDone) && (
              <button className="pri" disabled={pending} onClick={() =>
                start(async () => {
                  const r = await generateRound(event.id);
                  if ("error" in r && r.error) return setMsg(r.error);
                  const sent = "sent" in r ? r.sent : 0;
                  setMsg(`Ronda publicada: los jugadores ya ven su mesa${avisos(sent)}`);
                })
              }>
                Generar ronda {(round?.number ?? 0) + 1}
              </button>
            )}
          </div>
          {canClose && (
            <>
              <p style={{ margin: "12px 0 0" }}><b>Esta fecha ya se jugó y sigue abierta.</b> Hasta que la cierres no suma a la tabla ni reparte créditos.</p>
              <CloseReview
                eventId={event.id}
                onClosed={(sent) => setMsg(`Fecha cerrada: puestos y créditos asignados${avisos(sent)}`)}
              />
            </>
          )}
          {msg && <p className="note" role="status">{msg}</p>}
        </section>

        {round && (
          <section className="card">
            <h3>Resultados de la ronda</h3>
            <table className="stack">
              <thead><tr><th>Mesa</th><th>Partida</th><th>Reportes</th><th>Acción</th></tr></thead>
              <tbody>
                {current.map((m) => {
                  const [c, t] = matchStatus(m);
                  const agree = m.report1 && m.report1 === m.report2;
                  return (
                    <tr key={m.id} className={live.changed.has(m.id) ? "flash" : ""}>
                      <td data-l="Mesa">{m.table_number ?? "-"}</td>
                      <td data-l="Partida">{name.get(m.player1_id)} vs {m.player2_id ? name.get(m.player2_id) : "Bye"}</td>
                      <td data-l="Reportes">
                        {m.confirmed ? (
                          <span className="pill ok">{m.player2_id ? RESULT_LABEL[m.result!] : "Bye"}</span>
                        ) : (
                          <>
                            <span className={`pill ${c}`}>{t}</span>{" "}
                            {m.report1 && <span className="note">J1: {RESULT_LABEL[m.report1]} </span>}
                            {m.report2 && <span className="note">J2: {RESULT_LABEL[m.report2]}</span>}
                          </>
                        )}
                      </td>
                      <td data-l="Acción">
                        {m.player2_id && event.status !== "finished" && (
                          <div className="row acts">
                            {agree && !m.confirmed && (
                              <button className="pri" disabled={pending} onClick={() => run(() => confirmMatch(m.id, m.report1!))}>Confirmar</button>
                            )}
                            {(["p1", "tie", "p2"] as Result[]).map((r) => (
                              <button key={r} disabled={pending} onClick={() => run(() => confirmMatch(m.id, r))} aria-pressed={m.confirmed && m.result === r}>
                                {r === "p1" ? "J1" : r === "p2" ? "J2" : "Empate"}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        <section className="card">
          <h3>Jugadores ({live.players.length})</h3>
          <table>
            <thead><tr><th>Jugador</th><th>Check-in</th><th>Drop</th></tr></thead>
            <tbody>
              {live.players
                .slice()
                .sort((a, b) => a.display_name.localeCompare(b.display_name, "es"))
                .map((p) => (
                  <tr key={p.id}>
                    <td>{p.display_name}</td>
                    <td><input type="checkbox" aria-label={`Check-in de ${p.display_name}`} checked={p.checked_in} disabled={pending} onChange={(e) => run(() => setPlayerFlag(event.id, p.id, "checked_in", e.target.checked))} style={{ width: 24, minHeight: 24 }} /></td>
                    <td><input type="checkbox" aria-label={`Drop de ${p.display_name}`} checked={p.dropped} disabled={pending} onChange={(e) => run(() => setPlayerFlag(event.id, p.id, "dropped", e.target.checked))} style={{ width: 24, minHeight: 24 }} /></td>
                  </tr>
                ))}
            </tbody>
          </table>
          <form action={(f) => run(() => addPlayer(event.id, f))} className="form" style={{ marginTop: 14 }}>
            <label>
              Agregar jugador registrado
              <select id="player_id" name="player_id" defaultValue="">
                <option value="">Elegir…</option>
                {allPlayers.filter((p) => !name.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
              </select>
            </label>
            <label>o jugador nuevo sin cuenta<input id="new_name" name="new_name" placeholder="Nombre" /></label>
            <button disabled={pending}>Agregar</button>
          </form>
        </section>
      </div>

      <div>
        {event.status !== "finished" && <CheckinQr eventId={event.id} code={event.checkin_code} />}
        {event.status !== "finished" && (!round || event.tom) && (
          <TomImport
            pending={pending}
            linked={!!round}
            onImport={(t) =>
              start(async () => {
                const r = await importTom(event.id, t);
                if ("error" in r && r.error) return setMsg(r.error);
                if (!("ok" in r)) return;
                const parts: string[] = [];
                if (r.created) parts.push(r.created === 1 ? "1 ronda nueva" : `${r.created} rondas nuevas`);
                if (r.updated) parts.push(`${r.updated} resultado${r.updated === 1 ? "" : "s"} actualizado${r.updated === 1 ? "" : "s"}`);
                if (r.sent) parts.push(`${r.sent} aviso${r.sent === 1 ? "" : "s"} al celular`);
                const head = parts.length ? `Actualizado desde TOM: ${parts.join(", ")}.` : "Actualizado desde TOM: no había cambios.";
                setMsg(
                  r.pending
                    ? `${head} Faltan ${r.pending} resultado${r.pending === 1 ? "" : "s"} de la ronda ${r.rounds}.`
                    : `${head} Si fue la última ronda, cerrá la fecha para asignar puestos y créditos.`,
                );
              })
            }
          />
        )}
      </div>
    </div>
  );
}

function CheckinQr({ eventId, code }: { eventId: string; code: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = `${location.origin}/checkin/${eventId}?code=${code}`;
    QRCode.toDataURL(u, { margin: 1, width: 480 }).then((img) => {
      setSrc(img);
      setUrl(u);
    });
  }, [eventId, code]);
  return (
    <section className="card" style={{ margin: 0 }}>
      <h3>Check-in con QR</h3>
      <p className="note">Imprimilo o mostralo en la mesa. Cada jugador lo escanea con su celular y queda anotado.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img className="qr" src={src} alt="Código QR de check-in" />}
      <p className="note">Código manual: <b style={{ fontSize: 20, color: "var(--yel)" }}>{code}</b></p>
      <p className="note" style={{ wordBreak: "break-all" }}>{url}</p>
    </section>
  );
}

function TomImport({ onImport, pending, linked }: { onImport: (t: TomTournament) => void; pending: boolean; linked: boolean }) {
  const [t, setT] = useState<TomTournament | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="card">
      <h3>{linked ? "Actualizar desde TOM" : "Importar desde TOM"}</h3>
      <p className="note">
        {linked
          ? "Después de cada ronda, subí el .tdf que guarda TOM. Se agregan las rondas nuevas, se actualizan los resultados y los jugadores reciben su mesa en el celular."
          : "Subí el archivo .tdf que guarda TOM. Se cargan jugadores (por Player ID), rondas y resultados. Podés subirlo después de cada ronda para seguir el torneo en vivo."}
      </p>
      <div className="drop">
        <input
          type="file"
          id="tdf"
          accept=".tdf,.xml"
          aria-label="Archivo de TOM"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              setT(parseTdf(await f.text()));
              setErr(null);
            } catch (x) {
              setT(null);
              setErr(x instanceof Error ? x.message : "No se pudo leer el archivo.");
            }
          }}
        />
      </div>
      {err && <p className="err">{err}</p>}
      {t && (
        <>
          <p><b>{t.name}</b>: {t.players.length} jugadores, {t.rounds} rondas, {t.matches.length} partidas.</p>
          {t.warnings.length > 0 && (
            <ul className="note" style={{ margin: "0 0 12px", paddingLeft: 18 }}>
              {t.warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
          <button className="pri" disabled={pending} onClick={() => onImport(t)}>{linked ? "Actualizar la fecha" : "Importar a esta fecha"}</button>
        </>
      )}
    </section>
  );
}
