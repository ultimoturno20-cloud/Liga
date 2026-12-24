"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { claimResultPath, safeNext } from "@/lib/claim";
import { authErrorMessage, emailTypo } from "@/lib/signup";
import { signUpPlayer } from "./actions";

export function LoginForm({ claim }: { claim: { id: string; name: string } | null }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = claim ? claimResultPath(claim.id) : safeNext(params.get("next"));
  const [mode, setMode] = useState<"login" | "signup" | "reset">(params.get("modo") === "registro" ? "signup" : "login");
  const [noPid, setNoPid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = (m: typeof mode) => (e: React.MouseEvent) => {
    e.preventDefault();
    setMode(m);
    setError(null);
    setInfo(null);
  };

  async function submit(form: FormData) {
    // Para reclamar un perfil hace falta el Player ID: se avisa una vez y se deja seguir sin él.
    if (mode === "signup" && claim && !noPid && !String(form.get("pid") ?? "").trim()) {
      setNoPid(true);
      setInfo(null);
      return setError("Sin tu Player ID, el historial no se une solo a tu cuenta. Cargalo, o tocá «Crear cuenta» de nuevo para seguir sin él y pedirle al organizador que lo una.");
    }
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
    if (mode === "reset") {
      const typo = emailTypo(email);
      if (typo) {
        setError(`¿Quisiste decir ${typo}? Revisá el email.`);
        return setBusy(false);
      }
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent("/perfil?clave=nueva#clave")}`,
      });
      if (error && (error.code === "over_email_send_rate_limit" || error.status === 429))
        setError("Se pidieron muchos mails seguidos. Esperá unos minutos y probá de nuevo, o pedile al organizador que te cambie la contraseña.");
      else if (error) setError("No pudimos mandar el mail. Probá de nuevo en un rato o pedile al organizador que te cambie la contraseña.");
      else setInfo("Si ese email tiene cuenta, te llega un link para elegir una contraseña nueva. Abrilo en este mismo celular o compu, y fijate también en spam.");
      return setBusy(false);
    }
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
      <h2>{mode === "login" ? "Entrá a la liga" : mode === "signup" ? "Creá tu cuenta" : "Recuperá tu contraseña"}</h2>
      <p className="note" style={{ margin: 0 }}>
        {mode === "reset"
          ? "Poné el email de tu cuenta y te mandamos un link para elegir una contraseña nueva."
          : mode === "signup" && claim
            ? `Con tu Player ID, el perfil de ${claim.name} pasa a ser tuyo, con sus fechas y créditos.`
            : "Con tu cuenta ves tus mesas, reportás resultados y seguís tus créditos."}
      </p>
      <form onSubmit={(e) => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }} className="login" style={{ margin: 0 }}>
        {mode === "signup" && (
          <>
            <label>
              Nombre para mostrar
              <input id="name" name="name" required autoComplete="nickname" defaultValue={claim?.name} />
            </label>
            <label>
              Usuario de Pokémon TCG Live (opcional)
              <input id="tcg" name="tcg" />
            </label>
            <label>
              Player ID de Play! Pokémon{claim ? "" : " (opcional)"}
              <input id="pid" name="pid" inputMode="numeric" autoComplete="off" aria-describedby="pid-help" />
              <span id="pid-help" className="note">
                Es el número con el que te anotaste en el torneo. Une tu cuenta con las fechas que ya jugaste. Solo lo ven vos y el organizador.{" "}
                <Link href="/sumate" target="_blank">¿Dónde lo encuentro?</Link>
              </span>
            </label>
          </>
        )}
        <label>
          Email
          <input id="email" name="email" type="email" required autoComplete="email" />
        </label>
        {mode !== "reset" && (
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
        )}
        {error && <p className="err">{error}</p>}
        {info && <p className="note">{info}</p>}
        <button className="pri" disabled={busy}>
          {mode === "login" ? "Entrar" : mode === "signup" ? "Crear cuenta" : "Mandarme el link"}
        </button>
      </form>
      {mode === "login" && (
        <p className="note" style={{ margin: 0 }}>
          <a href="#" onClick={go("reset")}>¿Olvidaste tu contraseña?</a>
        </p>
      )}
      {mode === "reset" && (
        <p className="note" style={{ margin: 0 }}>
          ¿No te llega el mail o tu cuenta no tiene un email tuyo? Pedile al organizador en el local que te ponga una contraseña nueva.
        </p>
      )}
      <p className="note" style={{ margin: 0 }}>
        {mode === "login" ? "¿No tenés cuenta? " : mode === "signup" ? "¿Ya tenés cuenta? " : "¿Te acordaste? "}
        <a href="#" onClick={go(mode === "login" ? "signup" : "login")}>
          {mode === "login" ? "Registrate" : "Entrá"}
        </a>
      </p>
    </div>
  );
}
