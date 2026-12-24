"use client";
import { useState, useTransition } from "react";
import { money } from "@/lib/format";
import { DEFAULT_DISCOUNT, eventPrizes, PRIZE_SPLIT, prizePool, prizesTotal, suggestPrizes } from "@/lib/prizes";
import { saveEventPrizes } from "../../actions";

const toInputs = (prizes: number[]) =>
  Array.from({ length: Math.max(PRIZE_SPLIT.length, prizes.length) }, (_, i) => String(prizes[i] ?? 0));

/** Créditos por puesto de esta fecha, con una propuesta según jugadores, entrada y descuento. */
export function PrizeEditor({ eventId, own, league, players, fee }: {
  eventId: string;
  own: number[] | null;
  league: number[];
  players: number;
  fee: number;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  // null = sin tocar: sigue lo guardado (o lo que cambie en la inscripción).
  const [draft, setDraft] = useState<string[] | null>(null);
  const [playersIn, setPlayersIn] = useState<string | null>(null);
  const [feeIn, setFeeIn] = useState<string | null>(null);
  const [discount, setDiscount] = useState(String(DEFAULT_DISCOUNT));
  const [skip, setSkip] = useState<number[]>([]);

  const inputs = draft ?? toInputs(eventPrizes(own, league));
  const prizes = inputs.map((v) => (v.trim() === "" ? 0 : Number(v)));
  const nPlayers = Number(playersIn ?? players) || 0;
  const pool = prizePool(nPlayers, Number(feeIn ?? fee) || 0, Number(discount) || 0);

  const save = (value: number[] | null, ok: string) =>
    start(async () => {
      const r = await saveEventPrizes(eventId, value);
      if ("error" in r) return setMsg(r.error ?? "No se pudo guardar.");
      setDraft(null);
      setMsg(ok);
    });

  return (
    <section className="card" id="creditos" style={{ marginTop: 20 }}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <h3 style={{ margin: 0 }}>Créditos por puesto</h3>
        <span className={`pill ${own ? "ok" : "wait"}`}>{own ? "Propios de esta fecha" : "Los de la liga"}</span>
      </div>
      <p className="note">
        {own
          ? "Al cerrar la fecha se acreditan estos montos."
          : "Esta fecha todavía no tiene montos propios: al cerrarla se acreditan los de la liga."}
      </p>

      <form className="form" onSubmit={(e) => {
        e.preventDefault();
        setDraft(toInputs(suggestPrizes(pool, nPlayers, skip)));
        setMsg("Propuesta cargada. Revisala y guardá.");
      }}>
        <label>Jugadores
          <input id="prize_players" type="number" min={0} max={512} value={playersIn ?? String(players)} onChange={(e) => setPlayersIn(e.target.value)} />
        </label>
        <label>Entrada en $
          <input id="prize_fee" type="number" min={0} value={feeIn ?? String(fee)} onChange={(e) => setFeeIn(e.target.value)} />
        </label>
        <label>Descuento por jugador en $ (juez)
          <input id="prize_discount" type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </label>
        <button disabled={pending || pool === 0}>Proponer reparto</button>
      </form>
      <div className="evform" style={{ marginTop: 12 }}>
        <div>
          <span className="lbl">Puestos que ya tienen otro premio (van en $0)</span>
          <div className="chips" role="group" aria-label="Puestos con otro premio">
            {PRIZE_SPLIT.map((_, i) => {
              const place = i + 1;
              const on = skip.includes(place);
              return (
                <button key={place} type="button" aria-pressed={on} onClick={() => setSkip(on ? skip.filter((x) => x !== place) : [...skip, place])}>
                  {place}.º
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <p className="note">
        Pozo: <b>{money(pool)}</b>. Se propone {PRIZE_SPLIT.join(" / ")} %, redondeado a $100 para abajo.
      </p>

      <form onSubmit={(e) => { e.preventDefault(); save(prizes, "Créditos de la fecha guardados"); }}>
        <div className="form" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(110px,1fr))" }}>
          {inputs.map((v, i) => (
            <label key={i}>{i + 1}.º puesto
              <input id={`prize_${i + 1}`} type="number" min={0} step={1} value={v} onChange={(e) => setDraft(inputs.map((x, j) => (j === i ? e.target.value : x)))} />
            </label>
          ))}
        </div>
        <div className="row" style={{ marginTop: 12, alignItems: "center" }}>
          <button className="pri" disabled={pending || (!draft && !!own)}>{own || draft ? "Guardar créditos" : "Fijar estos montos para la fecha"}</button>
          {draft && <button type="button" className="ghost" disabled={pending} onClick={() => { setDraft(null); setMsg(null); }}>Descartar cambios</button>}
          {own && !draft && <button type="button" className="ghost" disabled={pending} onClick={() => save(null, "La fecha vuelve a usar los montos de la liga")}>Usar los de la liga</button>}
          <span>Total: <b>{money(prizesTotal(prizes))}</b>{draft && <span className="note"> · sin guardar</span>}</span>
        </div>
      </form>
      {msg && <p className="note" role="status">{msg}</p>}
    </section>
  );
}
