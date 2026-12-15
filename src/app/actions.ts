"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/data";
import type { Result } from "@/lib/swiss";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadBadges } from "@/lib/playerBadges";
import { cleanMotto, titleUnlocked } from "@/lib/titles";

export async function toggleMembership(leagueId: string, join: boolean) {
  const user = await getCurrentUser();
  if (!user?.playerId) throw new Error("Tenés que iniciar sesión");
  const supabase = await createClient();
  const q = join
    ? supabase.from("league_members").insert({ league_id: leagueId, player_id: user.playerId })
    : supabase.from("league_members").delete().eq("league_id", leagueId).eq("player_id", user.playerId);
  const { error } = await q;
  if (error) throw new Error(error.message);
  revalidatePath("/ligas");
}

export async function reportResult(matchId: string, result: Result) {
  const user = await getCurrentUser();
  if (!user) throw new Error("Tenés que iniciar sesión");
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_result", { p_match: matchId, p_result: result });
  if (error) return { error: error.message };
  return { ok: true };
}

export async function checkIn(eventId: string, code: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "Tenés que iniciar sesión" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("check_in", { p_event: eventId, p_code: code });
  if (error) return { error: error.message };
  return { ok: true };
}

export async function saveDecklist(eventId: string, archetype: string, list: string) {
  const user = await getCurrentUser();
  if (!user?.playerId) return { error: "Tenés que iniciar sesión" };
  const a = archetype.trim().replace(/\s+/g, " ");
  if (!a) return { error: "Poné el nombre del mazo" };
  if (a.length > 60) return { error: "El nombre del mazo es muy largo" };
  if (list.length > 6000) return { error: "La lista es muy larga" };
  const supabase = await createClient();
  const { error } = await supabase.from("decklists").upsert(
    { event_id: eventId, player_id: user.playerId, archetype: a, list: list.trim() || null, updated_at: new Date().toISOString() },
    { onConflict: "event_id,player_id" },
  );
  if (error) return { error: error.message.includes("row-level security") ? "La fecha ya terminó o no estás anotado" : error.message };
  revalidatePath(`/jugadores/${user.playerId}`);
  return { ok: true };
}

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  const user = await getCurrentUser();
  if (!user) return { error: "Tenés que iniciar sesión" };
  if (!/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return { error: "Suscripción inválida" };
  const supabase = await createClient();
  // Si el mismo navegador estaba con otra cuenta, se reasigna.
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  const { error } = await supabase
    .from("push_subscriptions")
    .insert({ endpoint: sub.endpoint, profile_id: user.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth });
  if (error) return { error: error.message };
  return { ok: true };
}

export async function deletePushSubscription(endpoint: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "Tenés que iniciar sesión" };
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { ok: true };
}

export async function updateProfile(input: { name: string; pokemonId: string; tcgLive: string; birthDate: string }) {
  const user = await getCurrentUser();
  if (!user) return { error: "Tenés que iniciar sesión" };
  const birth = input.birthDate.trim();
  if (birth && !/^\d{4}-\d{2}-\d{2}$/.test(birth)) return { error: "La fecha de nacimiento no es válida" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("update_my_profile", {
    p_name: input.name,
    p_pokemon_id: input.pokemonId,
    p_tcg_live: input.tcgLive,
    p_birth: birth || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true, playerId: data as string };
}

/** Guarda (o quita) el avatar subido al bucket y borra el anterior. */
export async function setAvatar(path: string | null) {
  const user = await getCurrentUser();
  if (!user?.playerId) return { error: "Tenés que iniciar sesión" };
  if (path !== null && !new RegExp(`^${user.id}/[A-Za-z0-9._-]{1,80}$`).test(path)) return { error: "Avatar inválido" };
  const supabase = await createClient();
  const { data: prev } = await supabase.from("players").select("avatar_path").eq("id", user.playerId).single();
  const { error } = await supabase.from("players").update({ avatar_path: path }).eq("id", user.playerId);
  if (error) return { error: error.message };
  if (prev?.avatar_path && prev.avatar_path !== path) await supabase.storage.from("avatars").remove([prev.avatar_path]);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Elige (o quita) el título del perfil. Valida que el jugador tenga la insignia que lo desbloquea. */
export async function setTitle(titleId: string | null) {
  const user = await getCurrentUser();
  if (!user?.playerId) return { error: "Tenés que iniciar sesión" };
  if (titleId) {
    const supabase = await createClient();
    const earned = new Set((await loadBadges(supabase, user.playerId)).filter((b) => b.earned).map((b) => b.id));
    if (!titleUnlocked(titleId, earned)) return { error: "Todavía no desbloqueaste ese título." };
  }
  const admin = createAdminClient();
  if (!admin) return { error: "Falta configurar la clave del servidor para guardar títulos." };
  const { error } = await admin.from("players").update({ title: titleId }).eq("id", user.playerId);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Guarda la frase libre que se muestra debajo del nombre (si no eligió un título especial). */
export async function setMotto(text: string) {
  const user = await getCurrentUser();
  if (!user?.playerId) return { error: "Tenés que iniciar sesión" };
  const r = cleanMotto(text);
  if ("error" in r) return r;
  const supabase = await createClient();
  const { error } = await supabase.from("players").update({ motto: r.motto }).eq("id", user.playerId);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true, motto: r.motto };
}

/** Inscripción online a una fecha. Devuelve si quedó adentro o en lista de espera. */
export async function registerForEvent(eventId: string, leagueId: string) {
  const user = await getCurrentUser();
  if (!user?.playerId) return { error: "Entrá con tu cuenta para anotarte." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_for_event", { p_event: eventId });
  if (error) return { error: error.message };
  revalidatePath(`/ligas/${leagueId}`);
  return { ok: true as const, status: data as "registered" | "waitlist" };
}

export async function payRegistrationWithCredits(eventId: string, leagueId: string) {
  const user = await getCurrentUser();
  if (!user?.playerId) return { error: "Tenés que iniciar sesión" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("pay_registration_credits", { p_event: eventId });
  if (error) return { error: error.message };
  revalidatePath(`/ligas/${leagueId}`);
  revalidatePath("/creditos");
  return { ok: true as const };
}

export async function notifyRegistrationTransfer(eventId: string, leagueId: string, ref: string) {
  const user = await getCurrentUser();
  if (!user?.playerId) return { error: "Tenés que iniciar sesión" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("notify_registration_transfer", { p_event: eventId, p_ref: ref.slice(0, 80) });
  if (error) return { error: error.message };
  revalidatePath(`/ligas/${leagueId}`);
  return { ok: true as const };
}

export async function cancelMyRegistration(eventId: string, leagueId: string) {
  const user = await getCurrentUser();
  if (!user?.playerId) return { error: "Tenés que iniciar sesión" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_registration", { p_event: eventId });
  if (error) return { error: error.message };
  revalidatePath(`/ligas/${leagueId}`);
  revalidatePath("/creditos");
  return { ok: true as const };
}
