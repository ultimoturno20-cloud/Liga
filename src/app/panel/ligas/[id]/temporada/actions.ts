"use server";
import { revalidatePath } from "next/cache";
import { getCurrentUser, getLeague, getLeagueEvents, getSeasonTable } from "@/lib/data";
import { seasonPodium, seasonPrizeReason } from "@/lib/season";
import { createClient } from "@/lib/supabase/server";

/** Cierra la temporada: congela el top 8 de la tabla y acredita los premios de cada puesto. */
export async function closeSeason(leagueId: string) {
  const user = await getCurrentUser();
  if (!user?.isStaff) return { error: "Solo el organizador puede hacer esto." };
  const league = await getLeague(leagueId);
  if (!league) return { error: "Esa liga no existe." };
  if (league.closed_at) return { error: "La temporada ya está cerrada." };
  const events = await getLeagueEvents(leagueId);
  if (events.some((e) => e.status === "checkin" || e.status === "running")) {
    return { error: "Hay una fecha en juego: cerrala antes de cerrar la temporada." };
  }
  const { table } = await getSeasonTable(league, events);
  const top = seasonPodium(table, league.season_prizes ?? []);
  if (!top.length) return { error: "Todavía no terminó ninguna fecha." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("close_season", {
    p_league: leagueId,
    p_places: top.map((p) => ({
      player_id: p.playerId,
      rank: p.rank,
      points: p.points,
      events: p.events,
      wins: p.wins,
      prize: p.prize,
      reason: seasonPrizeReason(p.rank, league.name),
    })),
  });
  if (error) return { error: error.message };
  revalidatePath(`/panel/ligas/${leagueId}`);
  revalidatePath(`/panel/ligas/${leagueId}/temporada`);
  revalidatePath(`/ligas/${leagueId}`);
  revalidatePath(`/ligas/${leagueId}/tabla`);
  revalidatePath("/creditos");
  return { ok: true as const, credited: top.filter((p) => p.prize > 0).length };
}
