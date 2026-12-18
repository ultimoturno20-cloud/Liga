"use client";
import { useState, useTransition } from "react";
import { linkPlayer } from "../../actions";

type Option = { id: string; display_name: string; pokemon_id: string | null };

/** Une esta cuenta con un jugador sin cuenta: queda un solo jugador con el historial de los dos. */
export function LinkPlayer({ playerId, options }: { playerId: string; options: Option[] }) {
  const [target, setTarget] = useState("");
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const chosen = options.find((o) => o.id === target);
  if (!options.length) return <p className="note">No hay jugadores sin cuenta para unir.</p>;
  return (
    <div className="form">
      <label>
        Jugador sin cuenta
        <select value={target} onChange={(e) => { setTarget(e.target.value); setSure(false); setErr(null); }}>
          <option value="">Elegí…</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>{o.display_name}{o.pokemon_id ? ` (${o.pokemon_id})` : ""}</option>
          ))}
        </select>
      </label>
      {chosen && !sure && <button onClick={() => setSure(true)}>Unir</button>}
      {chosen && sure && (
        <div className="row">
          <button className="pri" disabled={pending} onClick={() => start(async () => {
            const r = await linkPlayer(playerId, chosen.id);
            if (r?.error) setErr(r.error);
          })}>{pending ? "Uniendo…" : `Sí, unir con ${chosen.display_name}`}</button>
          <button disabled={pending} onClick={() => setSure(false)}>Cancelar</button>
        </div>
      )}
      {err && <p className="err">{err}</p>}
    </div>
  );
}
