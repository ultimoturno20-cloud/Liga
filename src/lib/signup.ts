// Validaciones del alta de jugadores, compartidas por el formulario y el servidor.

const DOMAIN_TYPOS: Record<string, string> = {
  "gmail.con": "gmail.com", "gmail.co": "gmail.com", "gmail.cm": "gmail.com", "gmial.com": "gmail.com",
  "gmai.com": "gmail.com", "gamil.com": "gmail.com", "gmal.com": "gmail.com", "gnail.com": "gmail.com",
  "gmail.com.ar": "gmail.com", "hotmail.con": "hotmail.com", "hotmial.com": "hotmail.com", "hotmai.com": "hotmail.com",
  "hotmail.co": "hotmail.com", "outlook.con": "outlook.com", "yahoo.con": "yahoo.com", "yahoo.com.ar.": "yahoo.com.ar",
  "icloud.con": "icloud.com",
};

/** Si el dominio parece mal escrito, devuelve el email corregido. */
export function emailTypo(email: string): string | null {
  const [user, domain] = email.trim().toLowerCase().split("@");
  if (!user || !domain) return null;
  const fix = DOMAIN_TYPOS[domain];
  return fix ? `${user}@${fix}` : null;
}

/** Traduce los errores de Supabase Auth a mensajes para el jugador. */
export function authErrorMessage(code: string | undefined, message: string): string {
  const m = message.toLowerCase();
  if (code === "over_email_send_rate_limit" || m.includes("rate limit"))
    return "Hay mucha gente registrándose al mismo tiempo. Esperá un par de minutos y probá de nuevo.";
  if (code === "email_exists" || code === "user_already_exists" || m.includes("already") || m.includes("registered"))
    return "Ya hay una cuenta con ese email. Tocá «Entrá» abajo e ingresá con tu contraseña.";
  if (code === "weak_password" || m.includes("password")) return "La contraseña tiene que tener al menos 6 caracteres.";
  if (code === "email_address_invalid" || m.includes("invalid") && m.includes("email")) return "Ese email no es válido. Revisalo.";
  return "No pudimos crear la cuenta. Probá de nuevo en un momento y, si sigue, avisale al organizador.";
}

/** Compara dos Player ID como lo hace la base: solo los números, sin ceros a la izquierda. */
export function samePid(a: string | null | undefined, b: string | null | undefined): boolean {
  const n = (x: string | null | undefined) => (x ?? "").replace(/\D/g, "").replace(/^0+/, "");
  return n(a) !== "" && n(a) === n(b);
}
