"use client";
import { useState, useTransition } from "react";
import { adminSetPassword, staffRenamePlayer } from "./accountActions";

type Msg = { ok?: boolean; text: string } | null;

/** Ficha de usuario: cambiar el nombre (organizador) y la contraseña (admin). */
export function RenamePlayer({ playerId, name }: { playerId: string; name: string }) {
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        const value = String(new FormData(e.currentTarget).get("name"));
        start(async () => {
          const r = await staffRenamePlayer(playerId, value);
          setMsg("error" in r ? { text: r.error ?? "No pudimos cambiarlo." } : { ok: true, text: "Nombre cambiado" });
        });
      }}
    >
      <label>Nombre<input name="name" required minLength={2} maxLength={40} defaultValue={name} /></label>
      <div className="row" style={{ alignItems: "center" }}>
        <button className="pri" disabled={pending}>{pending ? "Guardando…" : "Cambiar nombre"}</button>
      </div>
      {msg && <p className={msg.ok ? "okmsg" : "err"} role="status" style={{ margin: 0 }}>{msg.text}</p>}
    </form>
  );
}

export function SetPassword({ profileId, email }: { profileId: string; email: string | null }) {
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const value = String(new FormData(form).get("password"));
        start(async () => {
          const r = await adminSetPassword(profileId, value);
          if ("error" in r) return setMsg({ text: r.error ?? "No pudimos cambiarla." });
          form.reset();
          setMsg({ ok: true, text: `Listo. Pasale la contraseña nueva: entra con ${email ?? "su email"} y esa contraseña.` });
        });
      }}
    >
      <label>
        Contraseña nueva
        <input name="password" type="text" required minLength={6} maxLength={72} autoComplete="off" spellCheck={false} />
      </label>
      <div className="row" style={{ alignItems: "center" }}>
        <button className="pri" disabled={pending}>{pending ? "Guardando…" : "Cambiar contraseña"}</button>
      </div>
      {msg && <p className={msg.ok ? "okmsg" : "err"} role="status" style={{ margin: 0 }}>{msg.text}</p>}
    </form>
  );
}
