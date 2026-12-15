"use server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { cleanName } from "@/lib/users";

const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

/** El organizador le cambia el nombre a un jugador (con o sin cuenta). */
export async function staffRenamePlayer(playerId: string, name: string) {
  const user = await getCurrentUser();
  if (!user?.isStaff) return { error: "Solo el organizador puede hacer esto." };
  if (!isUuid(playerId)) return { error: "Jugador inválido." };
  const v = cleanName(name);
  if ("error" in v) return v;
  const supabase = await createClient();
  const { data: player, error } = await supabase
    .from("players")
    .update({ display_name: v.name })
    .eq("id", playerId)
    .select("profile_id")
    .single();
  if (error) return { error: "No pudimos cambiar el nombre. Probá de nuevo." };
  if (player.profile_id) {
    // El nombre de la cuenta (el de arriba a la derecha) va igual que el del jugador.
    await (createAdminClient() ?? supabase).from("profiles").update({ display_name: v.name }).eq("id", player.profile_id);
  }
  revalidatePath("/", "layout");
  return { ok: true as const };
}

/** El admin le pone una contraseña nueva a una cuenta, para quien no puede recuperarla por mail. */
export async function adminSetPassword(profileId: string, password: string) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") return { error: "Solo el admin puede cambiar contraseñas." };
  if (!isUuid(profileId)) return { error: "Cuenta inválida." };
  if (password.length < 6) return { error: "La contraseña tiene que tener al menos 6 caracteres." };
  if (password.length > 72) return { error: "La contraseña es muy larga (máximo 72 caracteres)." };
  const admin = createAdminClient();
  if (!admin) return { error: "Falta la clave secreta de Supabase en el servidor (SUPABASE_SECRET_KEY)." };
  const { data: target } = await admin.from("profiles").select("role").eq("id", profileId).maybeSingle();
  if (!target) return { error: "Esa cuenta no existe." };
  if (target.role === "admin" && profileId !== user.id)
    return { error: "No se le puede cambiar la contraseña a otro admin. Que use «¿Olvidaste tu contraseña?»." };
  const { error } = await admin.auth.admin.updateUserById(profileId, { password });
  if (error) return { error: error.code === "weak_password" ? "Esa contraseña es muy débil. Probá con una más larga." : "No pudimos cambiarla. Probá de nuevo." };
  return { ok: true as const };
}
