"use server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authErrorMessage, emailTypo } from "@/lib/signup";

/**
 * Alta de jugador sin mail de confirmación: la cuenta queda lista para entrar.
 * El servicio de mails de Supabase solo manda unos pocos por hora y trababa los registros en el local.
 * Si el servidor no tiene la clave secreta, devuelve fallback y el formulario usa el alta común con mail.
 */
export async function signUpPlayer(input: { email: string; password: string; name: string; tcg: string; pid: string }) {
  const admin = createAdminClient();
  if (!admin) return { fallback: true as const };
  const email = input.email.trim().toLowerCase();
  const name = input.name.replace(/\s+/g, " ").trim();
  const pid = input.pid.replace(/\s/g, "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Ese email no es válido. Revisalo." };
  if (emailTypo(email)) return { error: `¿Quisiste decir ${emailTypo(email)}? Revisá el email.` };
  if (input.password.length < 6) return { error: "La contraseña tiene que tener al menos 6 caracteres." };
  if (name.length < 2 || name.length > 40) return { error: "El nombre tiene que tener entre 2 y 40 letras." };
  if (pid && !/^[0-9]{4,12}$/.test(pid)) return { error: "El Player ID son solo números (entre 4 y 12)." };

  const { error } = await admin.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
    user_metadata: { display_name: name, tcg_live_user: input.tcg.trim().slice(0, 40), pokemon_id: pid },
  });
  if (error) return { error: authErrorMessage(error.code, error.message) };
  return { ok: true as const };
}
