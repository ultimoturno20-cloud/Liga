import type { Result } from "./swiss";

export type Role = "player" | "organizer" | "admin";
export type LeagueKind = "local" | "live";

export interface League {
  id: string;
  name: string;
  kind: LeagueKind;
  status: "upcoming" | "active" | "finished";
  description: string | null;
  format: string;
  starts_on: string | null;
  ends_on: string | null;
  best_of: number;
  top_cut: number;
  rounds_override: number | null;
  season_points: number[];
  attendance_points: number;
  credit_prizes: number[];
  season_prizes: number[];
  closed_at: string | null;
  capacity: number | null;
  payment_alias?: string | null;
}

export interface EventRow {
  id: string;
  league_id: string;
  number: number;
  starts_at: string;
  status: "scheduled" | "checkin" | "running" | "finished";
  total_rounds: number | null;
  round_minutes: number;
  checkin_code?: string;
  capacity?: number | null;
  entry_fee?: number;
  registration_open?: boolean;
  /** Créditos por puesto propios de la fecha; null = los de la liga. */
  credit_prizes?: number[] | null;
}

export interface Player {
  id: string;
  profile_id: string | null;
  display_name: string;
  pokemon_id: string | null;
  tcg_live_user: string | null;
  founder?: boolean;
  avatar_path?: string | null;
}

export interface EventPlayer {
  event_id: string;
  player_id: string;
  checked_in: boolean;
  dropped: boolean;
  final_rank: number | null;
}

export interface Round {
  id: string;
  event_id: string;
  number: number;
  status: "running" | "finished";
  ends_at: string | null;
}

export interface Match {
  id: string;
  round_id: string;
  event_id: string;
  table_number: number | null;
  player1_id: string;
  player2_id: string | null;
  report1: Result | null;
  report2: Result | null;
  result: Result | null;
  confirmed: boolean;
}

export interface CurrentUser {
  id: string;
  name: string;
  role: Role;
  playerId: string | null;
  avatarUrl: string | null;
  isStaff: boolean;
}
