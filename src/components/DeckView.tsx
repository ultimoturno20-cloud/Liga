"use client";
import { useState } from "react";
import { formatDecklist, limitlessUrl, parseDecklist } from "@/lib/decklist";

// Muestra una lista separada en Pokémon, entrenadores y energías, con enlace a cada carta en Limitless
// y un botón para copiarla e importarla en TCG Live o Limitless.
export function DeckView({ list }: { list: string }) {
  const deck = parseDecklist(list);
  const [copied, setCopied] = useState(false);
  const readable = deck.total > 0 && !deck.unknown.length;
  const text = readable ? formatDecklist(deck) : list;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  return (
    <div className="deckview">
      {readable ? (
        <div className="deckcols">
          {deck.sections.map((s) => (
            <div key={s.kind}>
              <h4>{s.label} <span className="note">{s.total}</span></h4>
              <ul>
                {s.cards.map((c, i) => {
                  const url = limitlessUrl(c);
                  return (
                    <li key={i}>
                      <span className="qty">{c.qty}</span>
                      {url ? <a href={url} target="_blank" rel="noopener noreferrer">{c.name}</a> : <span>{c.name}</span>}
                      {c.set && <span className="note"> {c.set} {c.number}</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <pre className="decklist">{list}</pre>
      )}
      <div className="row" style={{ alignItems: "center", marginTop: 8 }}>
        <button type="button" style={{ flex: "none" }} onClick={copy}>{copied ? "¡Copiada!" : "Copiar lista"}</button>
        {readable && <span className="note">{deck.total} cartas · pegala en TCG Live o Limitless para importarla</span>}
      </div>
    </div>
  );
}
