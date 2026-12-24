import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pairKey, suggestDuplicates, type Activity, type DuplicateSuggestion } from "./duplicates";
import { fmtDateShort } from "./format";
import type { StaffUser } from "./users";

type EventRef = { number: number; starts_at: string } | null;

/** Sugerencias para el Panel, separadas en pendientes y ya descartadas por el organizador. */
export async function getDuplicates(supabase: SupabaseClient, users: StaffUser[]) {
  const empty = { open: [] as DuplicateSuggestion[], dismissed: [] as DuplicateSuggestion[], error: null as string | null };
  const first = suggestDuplicates(users);
  if (!first.length) return empty;

  // Qué jugó cada uno, solo de los que coinciden.
  const ids = [...new Set(first.flatMap((s) => [s.account.player_id, s.unlinked.player_id]))];
  const list = ids.join(",");
  const [entries, signups, matches, discarded] = await Promise.all([
    supabase.from("event_players").select("player_id, event_id, events(number, starts_at)").in("player_id", ids),
    supabase.from("event_registrations").select("player_id, event_id, events(number, starts_at)").in("player_id", ids).neq("status", "cancelled"),
    supabase.from("matches").select("event_id, player1_id, player2_id").or(`player1_id.in.(${list}),player2_id.in.(${list})`),
    supabase.from("duplicate_dismissals").select("account_player_id, unlinked_player_id"),
  ]);
  const failed = [entries, signups, matches, discarded].find((r) => r.error);
  if (failed?.error) return { ...empty, error: failed.error.message };

  const played = new Set((matches.data ?? []).flatMap((m) => [`${m.player1_id}:${m.event_id}`, `${m.player2_id}:${m.event_id}`]));
  const activity: Activity[] = [...(entries.data ?? []), ...(signups.data ?? [])].map((r) => {
    const ev = r.events as unknown as EventRef;
    return {
      player_id: r.player_id,
      event_id: r.event_id,
      event: ev ? `Fecha ${ev.number} (${fmtDateShort(ev.starts_at)})` : "fecha",
      played: played.has(`${r.player_id}:${r.event_id}`),
    };
  });
  const hidden = new Set((discarded.data ?? []).map((d) => pairKey(d.account_player_id, d.unlinked_player_id)));
  const isHidden = (s: DuplicateSuggestion) => hidden.has(pairKey(s.account.player_id, s.unlinked.player_id));
  // Se descarta antes de elegir las mejores, para que aparezca la siguiente posible.
  return {
    open: suggestDuplicates(users, activity, hidden),
    dismissed: suggestDuplicates(users, activity).filter(isHidden),
    error: null,
  };
}
