import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pushConfigured, sendPushes, type PushMessage, type PushSub } from "./push";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;
type Row = PushSub & { profile_id: string };

/** Un aviso que falla nunca frena la acción del organizador. */
async function deliver(supabase: Db, items: { sub: PushSub; msg: PushMessage }[]) {
  try {
    const gone = await sendPushes(items);
    if (gone.length) await supabase.from("push_subscriptions").delete().in("endpoint", gone);
    return items.length - gone.length;
  } catch (e) {
    console.error("avisos", (e as Error).message);
    return 0;
  }
}

/** Manda un aviso distinto a cada perfil. Devuelve cuántos avisos salieron. */
export async function pushToProfiles(supabase: Db, byProfile: Map<string, PushMessage>) {
  if (!pushConfigured || !byProfile.size) return 0;
  const { data } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth, profile_id").in("profile_id", [...byProfile.keys()]);
  return deliver(supabase, ((data ?? []) as Row[]).map((s) => ({ sub: s, msg: byProfile.get(s.profile_id)! })));
}

/** Manda el mismo aviso a todos los que activaron los avisos (fecha nueva, check-in). */
export async function pushToAll(supabase: Db, msg: PushMessage) {
  if (!pushConfigured) return 0;
  const { data } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth");
  return deliver(supabase, ((data ?? []) as PushSub[]).map((sub) => ({ sub, msg })));
}

/** Pasa de jugador a perfil (los jugadores sin cuenta no reciben avisos). */
export async function byPlayerToProfile(supabase: Db, byPlayer: Map<string, PushMessage>) {
  const out = new Map<string, PushMessage>();
  if (!byPlayer.size) return out;
  const { data } = await supabase.from("players").select("id, profile_id").in("id", [...byPlayer.keys()]).not("profile_id", "is", null);
  for (const p of data ?? []) out.set(p.profile_id as string, byPlayer.get(p.id as string)!);
  return out;
}
