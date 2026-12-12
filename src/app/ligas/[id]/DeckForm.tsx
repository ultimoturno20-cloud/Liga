"use client";
import { useState, useTransition } from "react";
import { saveDecklist } from "../../actions";

export function DeckForm(props: { eventId: string; archetype: string; list: string; suggestions: string[] }) {
  const [archetype, setArchetype] = useState(props.archetype);
  const [list, setList] = useState(props.list);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="deckform"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveDecklist(props.eventId, archetype, list);
          setMsg(r.error ? { text: r.error } : { ok: true, text: "Lista guardada" });
        });
      }}
    >
      <label>
        Mazo
        <input
          name="archetype"
          list="arquetipos"
          required
          maxLength={60}
          placeholder="Por ejemplo, Dragapult ex"
          value={archetype}
          onChange={(e) => setArchetype(e.target.value)}
        />
        <datalist id="arquetipos">
          {props.suggestions.map((s) => <option key={s} value={s} />)}
        </datalist>
      </label>
      <label>
        Lista (opcional, pegala desde TCG Live)
        <textarea name="list" rows={6} maxLength={6000} value={list} onChange={(e) => setList(e.target.value)} placeholder={"Pokémon: 12\n4 Dreepy TWM 128\n…"} />
      </label>
      <div className="row" style={{ alignItems: "center" }}>
        <button className="pri" disabled={pending}>{pending ? "Guardando…" : props.archetype ? "Actualizar lista" : "Guardar lista"}</button>
        {msg && <span className={msg.ok ? "okmsg" : "err"} role="status">{msg.text}</span>}
      </div>
    </form>
  );
}
