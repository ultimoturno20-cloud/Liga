"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import type { DuplicateSuggestion } from "@/lib/duplicates";
import { dismissDuplicate, linkPlayer } from "../actions";

type Props = { open: DuplicateSuggestion[]; dismissed: DuplicateSuggestion[]; error: string | null };

const keyOf = (s: DuplicateSuggestion) => `${s.account.player_id}:${s.unlinked.player_id}`;
const fechas = (n: number) => (n === 1 ? "1 fecha jugada" : `${n} fechas jugadas`);

/** Cuentas que parecen ser de un jugador de TOM: el organizador las une o las descarta. */
export function Duplicates({ open, dismissed, error }: Props) {
  if (error) return <section className="card" id="duplicados"><p className="err">No se pudieron buscar cuentas duplicadas: {error}</p></section>;
  if (!open.length && !dismissed.length) return null;
  return (
    <section className="card" id="duplicados">
      <h3>¿Son la misma persona?</h3>
      {open.length ? (
        <>
          <p className="note">Estas cuentas se parecen a jugadores sin cuenta, casi siempre importados de TOM. Nada se une hasta que lo confirmes.</p>
          {open.map((s) => <Suggestion key={keyOf(s)} s={s} />)}
        </>
      ) : <p className="note">No queda ninguna coincidencia por revisar.</p>}
      {dismissed.length > 0 && (
        <details style={{ marginTop: 14 }}>
          <summary className="note" style={{ cursor: "pointer" }}>Descartadas ({dismissed.length})</summary>
          {dismissed.map((s) => <Dismissed key={keyOf(s)} s={s} />)}
        </details>
      )}
    </section>
  );
}

function Suggestion({ s }: { s: DuplicateSuggestion }) {
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { account: a, unlinked: u } = s;
  return (
    <article className="dup">
      <div className="dup-pair">
        <div>
          <span className="note">Cuenta</span>
          <Link href={`/panel/usuarios/${a.player_id}`}><b>{a.display_name}</b></Link>
          <span className="note">{a.email}</span>
          <span className="note">{a.pokemon_id ? `Player ID ${a.pokemon_id}` : "Sin Player ID"} · {fechas(a.events_played)}</span>
        </div>
        <div>
          <span className="note">Jugador sin cuenta</span>
          <Link href={`/panel/usuarios/${u.player_id}`}><b>{u.display_name}</b></Link>
          <span className="note">{u.pokemon_id ? `Player ID ${u.pokemon_id}` : "Sin Player ID"} · {fechas(u.events_played)}</span>
        </div>
      </div>
      <div>
        <span className={s.likely ? "pill ok" : "pill wait"}>{s.likely ? "Muy probable" : "Posible"}</span>
        <ul>
          {s.reasons.map((r) => <li key={r}>{r}</li>)}
          {s.warnings.map((w) => <li key={w} style={{ color: "var(--yel)" }}>{w}</li>)}
        </ul>
      </div>
      {sure && <p style={{ margin: 0 }}>Va a quedar un solo jugador, «{a.display_name}», con la cuenta, el historial y los créditos de los dos. No se puede deshacer.</p>}
      <div className="row">
        {sure ? (
          <>
            <button className="pri" disabled={pending} onClick={() => start(async () => {
              const r = await linkPlayer(a.player_id, u.player_id);
              if (r?.error) setErr(r.error);
            })}>{pending ? "Uniendo…" : "Sí, unir"}</button>
            <button disabled={pending} onClick={() => setSure(false)}>Cancelar</button>
          </>
        ) : (
          <>
            <button disabled={pending} onClick={() => { setSure(true); setErr(null); }}>Unir</button>
            <button disabled={pending} onClick={() => start(async () => {
              const r = await dismissDuplicate(a.player_id, u.player_id, true);
              if ("error" in r) setErr(r.error ?? null);
            })}>{pending ? "Descartando…" : "No son la misma persona"}</button>
          </>
        )}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
    </article>
  );
}

function Dismissed({ s }: { s: DuplicateSuggestion }) {
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="dup-off">
      <span>{s.account.display_name} y {s.unlinked.display_name}</span>
      <button disabled={pending} onClick={() => start(async () => {
        const r = await dismissDuplicate(s.account.player_id, s.unlinked.player_id, false);
        if ("error" in r) setErr(r.error ?? null);
      })}>Volver a sugerir</button>
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}
