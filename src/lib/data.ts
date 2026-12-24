import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { isConfigured } from "./supabase/env";
import { avatarUrl } from "./avatar";
import type { CurrentUser, EventRow, League, Match, Player, Round } from "./types";
import { seasonTable, standings, type MatchLike } from "./swiss";
import { playedButOpen } from "./closeReview";
import type { PlayedMatch } from "./stats";
import type { MyRegistration, Signup } from "./registration";
import { paymentRows } from "./payments";

export async function getCurrentUser(): Promise<CurrentUser | null> {
  if (!isConfigured) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;
  const [{ data: profile }, { data: player }] = await Promise.all([
    supabase.from("profiles").select("display_name, role").eq("id", uid).single(),
    supabase.from("players").select("id, avatar_path").eq("profile_id", uid).maybeSingle(),
  ]);
  const role = (profile?.role ?? "player") as CurrentUser["role"];
  return {
    id: uid,
    name: profile?.display_name ?? "Jugador",
    role,
    playerId: player?.id ?? null,
    avatarUrl: avatarUrl(player?.avatar_path),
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
    .select("id, league_id, number, starts_at, status, total_rounds, round_minutes, capacity, entry_fee, registration_open")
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
      .select("player_id, checked_in, dropped, final_rank, players(id, display_name, tcg_live_user, profile_id)")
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

/** Fechas de ligas sin terminar que ya se jugaron y siguen abiertas. */
export async function getUnclosedEvents(leagueId?: string) {
  const supabase = await createClient();
  let q = supabase
    .from("events")
    .select("id, number, starts_at, status, total_rounds, leagues!inner(name, status), rounds(id), matches(player2_id, confirmed)")
    .neq("status", "finished")
    .neq("leagues.status", "finished")
    .order("starts_at");
  if (leagueId) q = q.eq("league_id", leagueId);
  const { data } = await q;
  type Row = Pick<EventRow, "id" | "number" | "starts_at" | "status" | "total_rounds"> & {
    leagues: { name: string };
    rounds: { id: string }[];
    matches: { player2_id: string | null; confirmed: boolean }[];
  };
  return ((data ?? []) as unknown as Row[])
    .filter((e) =>
      playedButOpen({
        status: e.status,
        startsAt: e.starts_at,
        totalRounds: e.total_rounds,
        rounds: e.rounds.length,
        pending: e.matches.filter((m) => m.player2_id && !m.confirmed).length,
      }),
    )
    .map((e) => ({ id: e.id, number: e.number, startsAt: e.starts_at, league: e.leagues.name }));
}

type MatchRow = { event_id: string; player1_id: string; player2_id: string | null; result: Match["result"]; confirmed: boolean; rounds: { number: number } | null };

function toPlayed(rows: MatchRow[]): PlayedMatch[] {
  return rows
    .filter((m) => m.player2_id === null || m.confirmed)
    .map((m) => ({ eventId: m.event_id, round: m.rounds?.number ?? 0, p1: m.player1_id, p2: m.player2_id, result: m.result }));
}

const MATCH_COLS = "event_id, player1_id, player2_id, result, confirmed, rounds(number)";

/** Partidas confirmadas (y byes) de un jugador. */
export async function getPlayerMatches(playerId: string): Promise<PlayedMatch[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("matches").select(MATCH_COLS).or(`player1_id.eq.${playerId},player2_id.eq.${playerId}`);
  return toPlayed((data ?? []) as unknown as MatchRow[]);
}

/** Partidas confirmadas (y byes) de varias fechas. */
export async function getEventsMatches(eventIds: string[]): Promise<PlayedMatch[]> {
  if (!eventIds.length) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("matches").select(MATCH_COLS).in("event_id", eventIds);
  return toPlayed((data ?? []) as unknown as MatchRow[]);
}

/** Tabla de temporada de una liga, calculada desde los puestos de las fechas terminadas. */
export async function getSeasonTable(league: League, events: EventRow[]) {
  const finished = events.filter((e) => e.status === "finished");
  const supabase = await createClient();
  const { data } = finished.length
    ? await supabase
        .from("event_players")
        .select("event_id, player_id, final_rank, players(display_name, title, motto)")
        .in("event_id", finished.map((e) => e.id))
        .not("final_rank", "is", null)
    : { data: [] };
  type Row = { event_id: string; player_id: string; final_rank: number; players: { display_name: string; title: string | null; motto: string | null } };
  const rows = (data ?? []) as unknown as Row[];
  const table = seasonTable(
    rows.map((r) => ({ playerId: r.player_id, name: r.players.display_name, eventId: r.event_id, rank: r.final_rank })),
    league.season_points,
    league.attendance_points ?? 0,
    finished.map((e) => e.id),
  );
  return { table, rows, finished };
}

export interface SeasonStanding {
  player_id: string;
  rank: number;
  points: number;
  events: number;
  wins: number;
  prize: number;
  name: string;
}

/** Top final congelado al cerrar la temporada (vacío si todavía no se cerró). */
export async function getSeasonStandings(leagueId: string): Promise<SeasonStanding[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("season_standings")
    .select("player_id, rank, points, events, wins, prize, players(display_name)")
    .eq("league_id", leagueId)
    .order("rank");
  type Row = Omit<SeasonStanding, "name"> & { players: { display_name: string } | null };
  return ((data ?? []) as unknown as Row[]).map(({ players, ...r }) => ({ ...r, name: players?.display_name ?? "Jugador" }));
}

/** Inscripción online de una fecha: anotados (públicos), cupo, precio y la inscripción del jugador. */
export async function getEventRegistration(event: EventRow, league: League, playerId: string | null) {
  const supabase = await createClient();
  const [{ data: signups }, { data: mine }, { data: credit }] = await Promise.all([
    supabase.rpc("event_signups", { p_event: event.id }),
    playerId
      ? supabase.from("event_registrations").select("status, payment, paid, paid_amount, transfer_ref").eq("event_id", event.id).eq("player_id", playerId).maybeSingle()
      : Promise.resolve({ data: null }),
    playerId ? supabase.from("credit_balances").select("balance").eq("player_id", playerId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return {
    signups: (signups ?? []) as Signup[],
    mine: (mine as MyRegistration | null) ?? null,
    capacity: event.capacity ?? league.capacity ?? null,
    fee: event.entry_fee ?? 0,
    open: event.registration_open ?? true,
    alias: league.payment_alias ?? null,
    balance: (credit as { balance: number } | null)?.balance ?? 0,
  };
}

/** Quién pagó la entrada de una fecha: los que juegan (check-in, TOM) y los anotados online. */
export async function getEventPayments(eventId: string, status: EventRow["status"]) {
  const supabase = await createClient();
  const [players, regs, pays] = await Promise.all([
    supabase.from("event_players").select("checked_in, players(id, display_name)").eq("event_id", eventId),
    supabase
      .from("event_registrations")
      .select("player_id, status, payment, paid, paid_amount, transfer_ref, players(display_name)")
      .eq("event_id", eventId),
    supabase.from("event_payments").select("player_id, method, amount").eq("event_id", eventId),
  ]);
  type Input = Parameters<typeof paymentRows>[0];
  type P = { checked_in: boolean; players: { id: string; display_name: string } };
  type R = Omit<Input["registrations"][number], "display_name"> & { players: { display_name: string } };
  return {
    error: (players.error ?? regs.error ?? pays.error)?.message ?? null,
    rows: paymentRows({
      started: status === "running" || status === "finished",
      players: ((players.data ?? []) as unknown as P[]).map((p) => ({ ...p.players, checked_in: p.checked_in })),
      registrations: ((regs.data ?? []) as unknown as R[]).map(({ players: p, ...r }) => ({ ...r, display_name: p.display_name })),
      payments: (pays.data ?? []) as Input["payments"],
    }),
  };
}
