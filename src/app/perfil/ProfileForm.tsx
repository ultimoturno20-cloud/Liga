"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { updateProfile } from "../actions";

type Data = { name: string; pokemonId: string; tcgLive: string; birthDate: string };

export function ProfileForm({ initial }: { initial: Data }) {
  const [d, setD] = useState(initial);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string; playerId?: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof Data) => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value });
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form
      className="deckform"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateProfile(d);
          setMsg(r.error ? { text: r.error } : { ok: true, text: "Datos guardados", playerId: r.playerId });
        });
      }}
    >
      <label>
        Nombre para las tablas
        <input name="name" required minLength={2} maxLength={40} value={d.name} onChange={set("name")} autoComplete="name" />
      </label>
      <label>
        Player ID de Play! Pokémon
        <input
          name="pokemonId"
          inputMode="numeric"
          pattern="[0-9 ]{4,14}"
          maxLength={14}
          placeholder="Por ejemplo, 1234567"
          value={d.pokemonId}
          onChange={set("pokemonId")}
        />
        <span className="note">Si ya jugaste fechas cargadas desde TOM con este ID, se suman a tu historial.</span>
      </label>
      <label>
        Usuario de Pokémon TCG Live
        <input name="tcgLive" maxLength={40} placeholder="Por ejemplo, ash#1234" value={d.tcgLive} onChange={set("tcgLive")} autoComplete="off" />
      </label>
      <label>
        Fecha de nacimiento
        <input name="birthDate" type="date" min="1900-01-01" max={today} value={d.birthDate} onChange={set("birthDate")} />
        <span className="note">Solo la ven vos y el organizador. Sirve para la división por edad.</span>
      </label>
      <div className="row" style={{ alignItems: "center" }}>
        <button className="pri" disabled={pending} style={{ flex: "none", padding: "0 20px" }}>{pending ? "Guardando…" : "Guardar"}</button>
        {msg && (
          <span className={msg.ok ? "okmsg" : "err"} role="status">
            {msg.text}
            {msg.playerId && <> · <Link href={`/jugadores/${msg.playerId}`}>Ver mi perfil</Link></>}
          </span>
        )}
      </div>
    </form>
  );
}
