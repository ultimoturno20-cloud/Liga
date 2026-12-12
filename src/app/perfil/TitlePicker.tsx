"use client";
import { useState, useTransition } from "react";
import { setTitle } from "../actions";

export type TitleOption = { id: string; text: string; unlocked: boolean; lock?: string };

/** Elegir el título que se muestra debajo del nombre. Los bloqueados dicen qué insignia falta. */
export function TitlePicker({ current, options }: { current: string | null; options: TitleOption[] }) {
  const [value, setValue] = useState(current);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const pick = (id: string | null) =>
    start(async () => {
      const r = await setTitle(id);
      if (r.error) setMsg({ text: r.error });
      else {
        setValue(id);
        setMsg({ ok: true, text: id ? "Título guardado" : "Título quitado" });
      }
    });
  const free = options.filter((o) => !o.lock);
  const earned = options.filter((o) => o.lock);
  const chip = (o: TitleOption) => (
    <li key={o.id}>
      <button
        type="button"
        className={value === o.id ? "on" : ""}
        aria-pressed={value === o.id}
        disabled={pending || !o.unlocked}
        title={o.unlocked ? undefined : `Se desbloquea con la insignia ${o.lock}`}
        onClick={() => pick(value === o.id ? null : o.id)}
      >
        {o.unlocked ? "" : "🔒 "}{o.text}
        {o.lock && <small>{o.unlocked ? `Insignia ${o.lock}` : `Ganá la insignia ${o.lock}`}</small>}
      </button>
    </li>
  );
  return (
    <div>
      <p className="note" style={{ margin: 0 }}>
        Aparece debajo de tu nombre en tu perfil y en la tabla de la liga. Tocá uno para elegirlo; tocalo de nuevo para quitarlo.
      </p>
      <ul className="titles">{free.map(chip)}</ul>
      <h4 style={{ margin: "18px 0 0" }}>Con insignia</h4>
      <ul className="titles">{earned.map(chip)}</ul>
      {msg && <p className={msg.ok ? "okmsg" : "err"} role="status" style={{ marginBottom: 0 }}>{msg.text}</p>}
    </div>
  );
}
