import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { isConfigured } from "./supabase/env";
import type { CurrentUser, EventRow, League, Match, Player, Round } from "./types";
import { standings, type MatchLike } from "./swiss";

export async function getCurrentUser(): Promise<CurrentUser | null> {
  if (!isConfigured) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;
  const [{ data: profile }, { data: player }] = await Promise.all([
    supabase.from("profiles").select("display_name, role").eq("id", uid).single(),
    supabase.from("players").select("id").eq("profile_id", uid).maybeSingle(),
  ]);
  const role = (profile?.role ?? "player") as CurrentUser["role"];
  return {
    id: uid,
    name: profile?.display_name ?? "Jugador",
    role,
    playerId: player?.id ?? null,
    isStaff: role === "organizer" || role === "admin",
  };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireStaff() {
  const user = await requireUser();
  if (!user.isStaff) redirect("/ligas");
  return user;
}

export async function getLeagues(): Promise<League[]> {
  if (!isConfigured) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("leagues").select("*").order("starts_on", { ascending: false });
  return (data ?? []) as League[];
}

export async function getLeague(id: string): Promise<League | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("leagues").select("*").eq("id", id).maybeSingle();
  return data as League | null;
}

export async function getLeagueEvents(leagueId: string): Promise<EventRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select("id, league_id, number, starts_at, status, total_rounds, round_minutes")
    .eq("league_id", leagueId)
    .order("number");
  return (data ?? []) as EventRow[];
}

/** Fecha en curso de una liga, o la próxima, o la última. */
export function pickCurrentEvent(events: EventRow[]): EventRow | null {
  return (
    events.find((e) => e.status === "running" || e.status === "checkin") ??
    events.find((e) => e.status === "scheduled") ??
    events.at(-1) ??
    null
  );
}

export async function getEventSnapshot(eventId: string) {
  const supabase = await createClient();
  const [{ data: eps }, { data: rounds }, { data: matches }] = await Promise.all([
    supabase
      .from("event_players")
      .select("player_id, checked_in, dropped, final_rank, players(id, display_name, tcg_live_user, pokemon_id, profile_id)")
      .eq("event_id", eventId),
    supabase.from("rounds").select("*").eq("event_id", eventId).order("number"),
    supabase.from("matches").select("*").eq("event_id", eventId),
  ]);
  type EP = { player_id: string; checked_in: boolean; dropped: boolean; final_rank: number | null; players: Player };
  const entries = (eps ?? []) as unknown as EP[];
  return {
    entries,
    players: entries.map((e) => ({ ...e.players, dropped: e.dropped, checked_in: e.checked_in, final_rank: e.final_rank })),
    rounds: (rounds ?? []) as Round[],
    matches: (matches ?? []) as Match[],
  };
}

export function toMatchLike(matches: Match[], rounds: Round[]): MatchLike[] {
  const num = new Map(rounds.map((r) => [r.id, r.number]));
  return matches.map((m) => ({
    round: num.get(m.round_id) ?? 0,
    table: m.table_number,
    p1: m.player1_id,
    p2: m.player2_id,
    result: m.player2_id === null ? null : m.confirmed ? m.result : null,
  }));
}

export function eventStandings(snapshot: Awaited<ReturnType<typeof getEventSnapshot>>) {
  return standings(
    snapshot.players.map((p) => ({ id: p.id, name: p.display_name, dropped: p.dropped })),
    toMatchLike(snapshot.matches, snapshot.rounds),
  );
}
