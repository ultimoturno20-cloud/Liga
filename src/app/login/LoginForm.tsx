"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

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
    const supabase = createClient();
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setError("Email o contraseña incorrectos.");
      else {
        router.replace(next);
        router.refresh();
      }
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
          data: {
            display_name: String(form.get("name") ?? ""),
            tcg_live_user: String(form.get("tcg") ?? ""),
            pokemon_id: String(form.get("pid") ?? ""),
          },
        },
      });
      if (error) setError(error.message);
      else if (data.session) {
        router.replace(next);
        router.refresh();
      } else setInfo("Te mandamos un email para confirmar la cuenta.");
    }
    setBusy(false);
  }

  async function google() {
    await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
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
      <button onClick={google}>Seguir con Google</button>
      <p className="note" style={{ margin: 0 }}>
        {mode === "login" ? "¿No tenés cuenta? " : "¿Ya tenés cuenta? "}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setMode(mode === "login" ? "signup" : "login");
            setError(null);
          }}
        >
          {mode === "login" ? "Registrate" : "Entrá"}
        </a>
      </p>
    </div>
  );
}
