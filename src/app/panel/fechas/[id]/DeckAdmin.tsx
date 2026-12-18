"use client";
import { useMemo, useState, useTransition } from "react";
import { deckWarnings, formatDecklist, guessArchetype, parseDecklist } from "@/lib/decklist";
import { deleteDecklistAdmin, saveDecklistAdmin } from "../../actions";

// El organizador pega las listas exportadas de Limitless o TCG Live, jugador por jugador.

type P = { id: string; display_name: string; rank: number | null };
type D = { player_id: string; archetype: string; list: string | null };

export function DeckAdmin({ eventId, finished, players, decks, suggestions }: {
  eventId: string;
  finished: boolean;
  players: P[];
  decks: D[];
  suggestions: string[];
}) {
  const deckOf = new Map(decks.map((d) => [d.player_id, d]));
  const sorted = [...players].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || a.display_name.localeCompare(b.display_name));
  const [who, setWho] = useState<string>("");
  const [archetype, setArchetype] = useState("");
  const [list, setList] = useState("");
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const parsed = useMemo(() => parseDecklist(list), [list]);
  const warnings = list.trim() ? deckWarnings(parsed) : [];
  const counts = new Map<string, number>();
  for (const d of decks) counts.set(d.archetype, (counts.get(d.archetype) ?? 0) + 1);

  const pick = (id: string) => {
    const d = deckOf.get(id);
    setWho(id);
    setArchetype(d?.archetype ?? "");
    setList(d?.list ?? "");
    setMsg(null);
  };

  const onPaste = (text: string) => {
    setList(text);
    if (!archetype.trim()) setArchetype(guessArchetype(parseDecklist(text)));
  };

  const save = () =>
    start(async () => {
      // Si se entendió todo, se guarda prolija; si no, tal como se pegó.
      const clean = parsed.total && !parsed.unknown.length ? formatDecklist(parsed) : list;
      const r = await saveDecklistAdmin(eventId, who, archetype, clean);
      if (r.error) return setMsg({ text: r.error });
      const name = players.find((p) => p.id === who)?.display_name ?? "";
      // Pasa al siguiente jugador sin lista, para cargar varias seguidas.
      const next = sorted.find((p) => p.id !== who && !deckOf.has(p.id));
      if (next) pick(next.id);
      else setWho("");
      setMsg({ ok: true, text: `Lista de ${name} guardada` });
    });

  const remove = () =>
    start(async () => {
      const r = await deleteDecklistAdmin(eventId, who);
      setMsg(r.error ? { text: r.error } : { ok: true, text: "Lista borrada" });
      if (!r.error) { setArchetype(""); setList(""); }
    });

  return (
    <section className="card" id="mazos" style={{ marginTop: 20 }}>
      <h3>Listas de mazos ({decks.length} de {players.length})</h3>
      <p className="note">
        Pegá la lista que exporta Limitless o TCG Live (con los códigos de cada carta, por ejemplo «4 Dreepy TWM 128»). Los jugadores
        también pueden cargar la suya desde la página de la liga. {finished ? "La fecha terminó, así que las listas ya se ven en la página de mazos." : "Se publican cuando cerrás la fecha."}
      </p>
      {counts.size > 0 && (
        <div className="row" style={{ marginBottom: 12 }}>
          {[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([a, n]) => <span key={a} className="pill">{a} · {n}</span>)}
        </div>
      )}
      {players.length ? (
        <ul className="decks" style={{ marginBottom: 16 }}>
          {sorted.map((p) => {
            const d = deckOf.get(p.id);
            return (
              <li key={p.id}>
                <button type="button" className="deckrow" aria-pressed={who === p.id} onClick={() => pick(p.id)}>
                  <span className="pos">{p.rank ?? "-"}</span>
                  <span style={{ flex: 1, textAlign: "left" }}>
                    <b>{p.display_name}</b><br />
                    <span className="note">{d ? `${d.archetype}${d.list ? "" : " · sin lista"}` : "Sin mazo"}</span>
                  </span>
                  <span className="note">{d ? "Editar" : "Cargar"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="empty">Todavía no hay jugadores en esta fecha.</p>
      )}
      {who && (
        <form className="deckform" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <h3 style={{ margin: 0 }}>{players.find((p) => p.id === who)?.display_name}</h3>
          <label>
            Lista (pegala desde Limitless o TCG Live)
            <textarea
              rows={10}
              maxLength={6000}
              value={list}
              onChange={(e) => onPaste(e.target.value)}
              placeholder={"Pokémon: 12\n4 Dreepy TWM 128\n…\n\nTotal Cards: 60"}
            />
          </label>
          {list.trim() !== "" && (
            <p className="note" role="status">
              {parsed.sections.map((s) => `${s.label}: ${s.total}`).join(" · ")}{parsed.total ? ` · Total: ${parsed.total}` : ""}
              {warnings.map((w) => <span key={w} className="err" style={{ display: "block" }}>{w}</span>)}
            </p>
          )}
          <label>
            Mazo
            <input list="arquetipos-panel" required maxLength={60} placeholder="Por ejemplo, Dragapult ex" value={archetype} onChange={(e) => setArchetype(e.target.value)} />
            <datalist id="arquetipos-panel">{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
          </label>
          <div className="row" style={{ alignItems: "center" }}>
            <button className="pri" disabled={pending}>{pending ? "Guardando…" : "Guardar lista"}</button>
            {deckOf.has(who) && <button type="button" disabled={pending} onClick={remove}>Borrar</button>}
            <button type="button" disabled={pending} onClick={() => setWho("")}>Cerrar</button>
          </div>
        </form>
      )}
      {msg && <p className={msg.ok ? "okmsg" : "err"} role="status">{msg.text}</p>}
    </section>
  );
}
