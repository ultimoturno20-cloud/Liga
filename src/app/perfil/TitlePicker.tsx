"use client";
import { useState, useTransition } from "react";
import { setMotto, setTitle } from "../actions";
import { MOTTO_EXAMPLES, MOTTO_MAX, type TitleColor } from "@/lib/titles";

export type TitleOption = { id: string; text: string; color: TitleColor; unlocked: boolean; lock: string };

/** Frase libre + títulos especiales con color que se desbloquean con insignias. */
export function TitlePicker({ title, motto, options }: { title: string | null; motto: string | null; options: TitleOption[] }) {
  const [special, setSpecial] = useState(title);
  const [saved, setSaved] = useState(motto ?? "");
  const [text, setText] = useState(motto ?? "");
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const example = MOTTO_EXAMPLES[0];

  const pick = (id: string | null) =>
    start(async () => {
      const r = await setTitle(id);
      if (r.error) return setMsg({ text: r.error });
      setSpecial(id);
      setMsg({ ok: true, text: id ? "Título especial elegido" : "Ahora se muestra tu frase" });
    });
  const save = () =>
    start(async () => {
      const r = await setMotto(text);
      if ("error" in r) return setMsg({ text: r.error ?? "No se pudo guardar" });
      setSaved(r.motto ?? "");
      setText(r.motto ?? "");
      if (special) {
        // Al escribir una frase nueva, pasa a mostrarse la frase.
        const t = await setTitle(null);
        if (!t.error) setSpecial(null);
      }
      setMsg({ ok: true, text: r.motto ? "Frase guardada" : "Frase borrada" });
    });

  const current = options.find((o) => o.id === special);
  return (
    <div>
      <p className="note" style={{ margin: 0 }}>Se ve debajo de tu nombre en tu perfil y en la tabla de la liga.</p>
      <p style={{ margin: "12px 0 0" }}>
        Ahora se muestra:{" "}
        {current ? <span className={`ptitle tc tc-${current.color}`}>{current.text}</span>
          : saved ? <span className="ptitle free">{saved}</span>
          : <span className="note">nada todavía</span>}
      </p>

      <h4 style={{ margin: "18px 0 6px" }}>Tu frase</h4>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          id="motto"
          value={text}
          maxLength={MOTTO_MAX}
          placeholder={`Por ejemplo, ${example}`}
          onChange={(e) => setText(e.target.value)}
          style={{ flex: 1 }}
        />
        <button className="pri" disabled={pending || (text.trim() === saved && !special)} style={{ flex: "none", padding: "0 18px" }}>
          {pending ? "…" : "Guardar frase"}
        </button>
      </form>
      <p className="note" style={{ margin: "4px 0 0" }}>Lo que quieras, hasta {MOTTO_MAX} caracteres. {[...text].length}/{MOTTO_MAX}</p>

      <h4 style={{ margin: "18px 0 0" }}>Títulos especiales</h4>
      <p className="note" style={{ margin: "2px 0 0" }}>Se desbloquean ganando insignias y reemplazan a tu frase mientras los tengas puestos.</p>
      <ul className="titles">
        {options.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              className={`tc tc-${o.color} ${special === o.id ? "on" : ""}`}
              aria-pressed={special === o.id}
              disabled={pending || !o.unlocked}
              title={o.unlocked ? undefined : `Se desbloquea con la insignia ${o.lock}`}
              onClick={() => pick(special === o.id ? null : o.id)}
            >
              {o.unlocked ? "" : "🔒 "}{o.text}
              <small>{o.unlocked ? (special === o.id ? "Puesto · tocá para sacarlo" : `Insignia ${o.lock}`) : `Ganá la insignia ${o.lock}`}</small>
            </button>
          </li>
        ))}
      </ul>
      {msg && <p className={msg.ok ? "okmsg" : "err"} role="status" style={{ marginBottom: 0 }}>{msg.text}</p>}
    </div>
  );
}
