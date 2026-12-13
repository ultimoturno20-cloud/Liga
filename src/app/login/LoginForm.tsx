"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { authErrorMessage, emailTypo } from "@/lib/signup";
import { signUpPlayer } from "./actions";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const rawNext = params.get("next") ?? "/ligas";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/ligas";
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(form: FormData) {
    setBusy(true);
    setError(null);
    setInfo(null);
    const supabase = createClient();
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    const done = () => {
      router.replace(next);
      router.refresh();
    };
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error) return done();
      if (error.code === "email_not_confirmed") setError("Todavía no confirmaste tu email. Buscá el mail de la liga (fijate en spam).");
      else {
        const typo = emailTypo(email);
        setError(
          typo
            ? `Email o contraseña incorrectos. ¿Quisiste decir ${typo}?`
            : "Email o contraseña incorrectos. Si todavía no tenés cuenta, tocá «Registrate» abajo.",
        );
      }
    } else {
      const fields = {
        email,
        password,
        name: String(form.get("name") ?? ""),
        tcg: String(form.get("tcg") ?? ""),
        pid: String(form.get("pid") ?? ""),
      };
      const r = await signUpPlayer(fields).catch(() => ({ error: "No pudimos conectarnos. Revisá tu internet y probá de nuevo." }));
      if ("ok" in r) {
        // Cuenta creada y confirmada: se entra directo.
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setError("La cuenta se creó. Entrá con tu email y contraseña.");
        else return done();
      } else if ("error" in r) setError(r.error ?? "No pudimos crear la cuenta.");
      else {
        // Sin clave del servidor: alta común con mail de confirmación.
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
            data: { display_name: fields.name, tcg_live_user: fields.tcg, pokemon_id: fields.pid },
          },
        });
        if (error) setError(authErrorMessage(error.code, error.message));
        else if (data.session) return done();
        else setInfo("Te mandamos un email para confirmar la cuenta. Fijate también en spam.");
      }
    }
    setBusy(false);
  }

  return (
    <div className="login card">
      <h2>{mode === "login" ? "Entrá a la liga" : "Creá tu cuenta"}</h2>
      <p className="note" style={{ margin: 0 }}>
        Con tu cuenta ves tus mesas, reportás resultados y seguís tus créditos.
      </p>
      <form action={submit} className="login" style={{ margin: 0 }}>
        {mode === "signup" && (
          <>
            <label>
              Nombre para mostrar
              <input id="name" name="name" required autoComplete="nickname" />
            </label>
            <label>
              Usuario de Pokémon TCG Live (opcional)
              <input id="tcg" name="tcg" />
            </label>
            <label>
              Player ID de Play! Pokémon (opcional)
              <input id="pid" name="pid" inputMode="numeric" />
            </label>
          </>
        )}
        <label>
          Email
          <input id="email" name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Contraseña
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </label>
        {error && <p className="err">{error}</p>}
        {info && <p className="note">{info}</p>}
        <button className="pri" disabled={busy}>
          {mode === "login" ? "Entrar" : "Crear cuenta"}
        </button>
      </form>
      <p className="note" style={{ margin: 0 }}>
        {mode === "login" ? "¿No tenés cuenta? " : "¿Ya tenés cuenta? "}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setMode(mode === "login" ? "signup" : "login");
            setError(null);
            setInfo(null);
          }}
        >
          {mode === "login" ? "Registrate" : "Entrá"}
        </a>
      </p>
    </div>
  );
}
