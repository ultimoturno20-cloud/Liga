import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeBadges } from "./badges";
import { getPlayerMatches } from "./data";
import type { LeagueKind } from "./types";

/** Insignias de un jugador, calculadas desde su historial (para validar títulos). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadBadges(supabase: SupabaseClient<any, any, any>, playerId: string) {
  const [{ data: player }, { data: eps }, matches, { data: decks }] = await Promise.all([
    supabase.from("players").select("founder").eq("id", playerId).maybeSingle(),
    supabase.from("event_players").select("event_id, final_rank, events(starts_at, status, leagues(kind))").eq("player_id", playerId),
    getPlayerMatches(playerId),
    supabase.from("decklists").select("event_id, archetype").eq("player_id", playerId),
  ]);
  type Ep = { event_id: string; final_rank: number | null; events: { starts_at: string; status: string; leagues: { kind: LeagueKind } } };
  const events = ((eps ?? []) as unknown as Ep[]).sort((a, b) => b.events.starts_at.localeCompare(a.events.starts_at));
  return computeBadges(playerId, {
    events: events.map((e) => ({ eventId: e.event_id, kind: e.events.leagues.kind, rank: e.final_rank, finished: e.events.status === "finished" })),
    matches,
    decks: (decks ?? []).map((d) => ({ eventId: d.event_id, archetype: d.archetype as string })),
    founder: !!player?.founder,
  });
}
