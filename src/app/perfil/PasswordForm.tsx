"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Cambia la contraseña de la cuenta con sesión iniciada (también al volver del link de recuperación). */
export function PasswordForm({ recovering }: { recovering: boolean }) {
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="deckform"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const pass = String(f.get("password"));
        if (pass.length < 6) return setMsg({ text: "La contraseña tiene que tener al menos 6 caracteres." });
        if (pass !== String(f.get("repeat"))) return setMsg({ text: "Las dos contraseñas no coinciden." });
        setBusy(true);
        setMsg(null);
        const { error } = await createClient().auth.updateUser({ password: pass });
        setBusy(false);
        if (!error) {
          form.reset();
          return setMsg({ ok: true, text: "Listo, la próxima vez entrá con la contraseña nueva." });
        }
        if (error.code === "same_password") setMsg({ text: "Es igual a la que ya tenías. Elegí otra." });
        else if (error.code === "weak_password") setMsg({ text: "Esa contraseña es muy débil. Probá con una más larga." });
        else if (error.code === "reauthentication_needed" || error.code === "session_not_found")
          setMsg({ text: "Por seguridad, salí y volvé a entrar (o pedí el link de recuperación) antes de cambiarla." });
        else setMsg({ text: "No pudimos cambiarla. Probá de nuevo en un rato." });
      }}
    >
      {recovering && <p className="okmsg" style={{ margin: 0 }}>Entraste con el link del mail. Elegí tu contraseña nueva.</p>}
      <label>
        Contraseña nueva
        <input name="password" type="password" required minLength={6} autoComplete="new-password" autoFocus={recovering} />
      </label>
      <label>
        Repetila
        <input name="repeat" type="password" required minLength={6} autoComplete="new-password" />
      </label>
      <div className="row" style={{ alignItems: "center" }}>
        <button className="pri" disabled={busy} style={{ flex: "none", padding: "0 20px" }}>{busy ? "Guardando…" : "Cambiar contraseña"}</button>
        {msg && <span className={msg.ok ? "okmsg" : "err"} role="status">{msg.text}</span>}
      </div>
    </form>
  );
}
