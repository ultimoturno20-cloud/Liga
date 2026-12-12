"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { eventStandings, getCurrentUser, getEventSnapshot, toMatchLike } from "@/lib/data";
import { pairNextRound, suggestedRounds, type Result } from "@/lib/swiss";
import type { TomTournament } from "@/lib/tom";
import { pushConfigured, sendPushes, type PushMessage, type PushSub } from "@/lib/push";

async function staff() {
  const user = await getCurrentUser();
  if (!user?.isStaff) throw new Error("Solo el organizador puede hacer esto");
  return { user, supabase: await createClient() };
}

const nums = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[,\s]+/)
    .map((x) => parseInt(x, 10))
    .filter((x) => !Number.isNaN(x));
const intOrNull = (v: FormDataEntryValue | null) => (String(v ?? "").trim() === "" ? null : parseInt(String(v), 10));
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();
// Los horarios se cargan en hora de Argentina.
const arTime = (v: FormDataEntryValue | null) => (str(v) ? `${str(v)}:00-03:00` : null);

function leagueFields(f: FormData) {
  return {
    name: str(f.get("name")),
    kind: str(f.get("kind")) === "live" ? "live" : "local",
    status: str(f.get("status")) || "upcoming",
    format: str(f.get("format")) || "Estándar",
    description: str(f.get("description")) || null,
    starts_on: str(f.get("starts_on")) || null,
    ends_on: str(f.get("ends_on")) || null,
    best_of: Number(f.get("best_of")) === 3 ? 3 : 1,
    top_cut: Number(f.get("top_cut")) || 0,
    rounds_override: intOrNull(f.get("rounds_override")),
    season_points: nums(f.get("season_points")),
    credit_prizes: nums(f.get("credit_prizes")),
    capacity: intOrNull(f.get("capacity")),
  };
}

export async function createLeague(f: FormData) {
  const { supabase } = await staff();
  const { data, error } = await supabase.from("leagues").insert(leagueFields(f)).select("id").single();
  if (error) throw new Error(error.message);
  redirect(`/panel/ligas/${data.id}`);
}

export async function updateLeague(id: string, f: FormData) {
  const { supabase } = await staff();
  const { error } = await supabase.from("leagues").update(leagueFields(f)).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/panel/ligas/${id}`);
}

export async function createEvent(leagueId: string, f: FormData) {
  const { supabase } = await staff();
  const { data: last } = await supabase
    .from("events")
    .select("number")
    .eq("league_id", leagueId)
    .order("number", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("events").insert({
    league_id: leagueId,
    number: (last?.number ?? 0) + 1,
    starts_at: arTime(f.get("starts_at")),
    round_minutes: Number(f.get("round_minutes")) || 50,
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/panel/ligas/${leagueId}`);
}

export async function setEventStatus(eventId: string, status: "scheduled" | "checkin") {
  const { supabase } = await staff();
  await supabase.from("events").update({ status }).eq("id", eventId);
  revalidatePath(`/panel/fechas/${eventId}`);
}

export async function addPlayer(eventId: string, f: FormData) {
  const { supabase } = await staff();
  let playerId = str(f.get("player_id"));
  const newName = str(f.get("new_name"));
  if (!playerId && newName) {
    const { data, error } = await supabase.from("players").insert({ display_name: newName }).select("id").single();
    if (error) throw new Error(error.message);
    playerId = data.id;
  }
  if (!playerId) return;
  await supabase
    .from("event_players")
    .upsert({ event_id: eventId, player_id: playerId, checked_in: true }, { onConflict: "event_id,player_id" });
  revalidatePath(`/panel/fechas/${eventId}`);
}

export async function setPlayerFlag(eventId: string, playerId: string, field: "checked_in" | "dropped", value: boolean) {
  const { supabase } = await staff();
  await supabase.from("event_players").update({ [field]: value }).eq("event_id", eventId).eq("player_id", playerId);
  revalidatePath(`/panel/fechas/${eventId}`);
}

export async function generateRound(eventId: string) {
  const { supabase } = await staff();
  const { data: ev } = await supabase.from("events").select("*, leagues(rounds_override)").eq("id", eventId).single();
  if (!ev) throw new Error("Fecha inexistente");
  const snap = await getEventSnapshot(eventId);
  const last = snap.rounds.at(-1);
  if (last && snap.matches.some((m) => m.round_id === last.id && m.player2_id && !m.confirmed)) {
    return { error: "Hay resultados sin confirmar en la ronda actual." };
  }
  const anyCheckin = snap.players.some((p) => p.checked_in);
  const active = snap.players.filter((p) => (anyCheckin ? p.checked_in : true));
  if (active.filter((p) => !p.dropped).length < 2) return { error: "Hacen falta al menos 2 jugadores con check-in." };

  const total = ev.total_rounds ?? ev.leagues?.rounds_override ?? suggestedRounds(active.length);
  const number = (last?.number ?? 0) + 1;
  if (number > total) return { error: "Ya se jugaron todas las rondas. Cerrá la fecha." };

  const pairs = pairNextRound(
    active.map((p) => ({ id: p.id, name: p.display_name, dropped: p.dropped })),
    toMatchLike(snap.matches, snap.rounds),
  );
  if (last) await supabase.from("rounds").update({ status: "finished" }).eq("id", last.id);
  const endsAt = new Date(Date.now() + ev.round_minutes * 60000).toISOString();
  const { data: round, error } = await supabase
    .from("rounds")
    .insert({ event_id: eventId, number, ends_at: endsAt })
    .select("id")
    .single();
  if (error) return { error: error.message };
  const { error: mErr } = await supabase.from("matches").insert(
    pairs.map((p) => ({
      round_id: round.id,
      event_id: eventId,
      table_number: p.table,
      player1_id: p.p1,
      player2_id: p.p2,
      confirmed: p.p2 === null,
    })),
  );
  if (mErr) return { error: mErr.message };
  await supabase.from("events").update({ status: "running", total_rounds: total }).eq("id", eventId);
  revalidatePath(`/panel/fechas/${eventId}`);
  const sent = await notifyRound(supabase, {
    leagueId: ev.league_id,
    number,
    total,
    minutes: ev.round_minutes,
    pairs,
    names: new Map(snap.players.map((p) => [p.id, { name: p.display_name, profile: p.profile_id }])),
  });
  return { ok: true, sent };
}

/** Avisa a cada jugador su mesa y rival. Devuelve cuántos avisos salieron. */
async function notifyRound(
  supabase: Awaited<ReturnType<typeof createClient>>,
  r: {
    leagueId: string;
    number: number;
    total: number;
    minutes: number;
    pairs: { table: number | null; p1: string; p2: string | null }[];
    names: Map<string, { name: string; profile: string | null }>;
  },
) {
  if (!pushConfigured) return 0;
  const msgFor = new Map<string, PushMessage>();
  const url = `/ligas/${r.leagueId}`;
  const tag = `ronda-${r.leagueId}`;
  for (const p of r.pairs) {
    const title = `Ronda ${r.number} de ${r.total}`;
    if (!p.p2) {
      msgFor.set(p.p1, { title, body: "Te tocó bye: sumás la victoria. Descansá hasta la próxima ronda.", url, tag });
      continue;
    }
    for (const [me, opp] of [[p.p1, p.p2], [p.p2, p.p1]] as const) {
      const rival = r.names.get(opp)?.name ?? "tu rival";
      msgFor.set(me, { title: `${title} · Mesa ${p.table ?? "-"}`, body: `Jugás contra ${rival}. Tienen ${r.minutes} minutos.`, url, tag });
    }
  }
  const byProfile = new Map<string, PushMessage>();
  for (const [pid, msg] of msgFor) {
    const prof = r.names.get(pid)?.profile;
    if (prof) byProfile.set(prof, msg);
  }
  if (!byProfile.size) return 0;
  const { data: subs } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth, profile_id").in("profile_id", [...byProfile.keys()]);
  const items = ((subs ?? []) as (PushSub & { profile_id: string })[]).map((s) => ({ sub: s, msg: byProfile.get(s.profile_id)! }));
  const gone = await sendPushes(items);
  if (gone.length) await supabase.from("push_subscriptions").delete().in("endpoint", gone);
  return items.length - gone.length;
}

export async function confirmMatch(matchId: string, result: Result) {
  const { supabase } = await staff();
  const { error } = await supabase.rpc("confirm_result", { p_match: matchId, p_result: result });
  if (error) return { error: error.message };
  return { ok: true };
}

export async function closeEvent(eventId: string) {
  const { user, supabase } = await staff();
  const snap = await getEventSnapshot(eventId);
  if (snap.matches.some((m) => m.player2_id && !m.confirmed)) return { error: "Hay resultados sin confirmar." };
  const { data: ev } = await supabase.from("events").select("number, league_id, leagues(credit_prizes)").eq("id", eventId).single();
  if (!ev) return { error: "Fecha inexistente" };
  const table = eventStandings(snap);
  for (const [i, r] of table.entries()) {
    await supabase.from("event_players").update({ final_rank: i + 1 }).eq("event_id", eventId).eq("player_id", r.id);
  }
  const prizes: number[] = (ev.leagues as unknown as { credit_prizes: number[] } | null)?.credit_prizes ?? [];
  const tx = table
    .slice(0, prizes.length)
    .map((r, i) => ({
      player_id: r.id,
      amount: prizes[i],
      reason: `${i + 1}.º puesto, fecha ${ev.number}`,
      league_id: ev.league_id,
      event_id: eventId,
      created_by: user.id,
    }))
    .filter((t) => t.amount > 0);
  if (tx.length) await supabase.from("credit_transactions").insert(tx);
  const lastRound = snap.rounds.at(-1);
  if (lastRound) await supabase.from("rounds").update({ status: "finished" }).eq("id", lastRound.id);
  await supabase.from("events").update({ status: "finished" }).eq("id", eventId);
  revalidatePath(`/panel/fechas/${eventId}`);
  return { ok: true, credited: tx.length };
}

export async function adjustCredits(f: FormData) {
  const { user, supabase } = await staff();
  const amount = Math.abs(parseInt(str(f.get("amount")), 10) || 0) * (str(f.get("sign")) === "-" ? -1 : 1);
  if (!amount) return;
  const { error } = await supabase.from("credit_transactions").insert({
    player_id: str(f.get("player_id")),
    amount,
    reason: str(f.get("reason")) || (amount > 0 ? "Ajuste" : "Canje en el local"),
    created_by: user.id,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/panel");
  revalidatePath("/creditos");
}

/** Carga jugadores, rondas y resultados de un archivo de TOM en una fecha. */
export async function importTom(eventId: string, t: TomTournament) {
  const { supabase } = await staff();
  const { count } = await supabase.from("rounds").select("id", { count: "exact", head: true }).eq("event_id", eventId);
  if (count) return { error: "La fecha ya tiene rondas. Importá en una fecha nueva." };

  const ids = t.players.map((p) => p.pokemonId).filter(Boolean);
  const { data: existing } = await supabase.from("players").select("id, pokemon_id").in("pokemon_id", ids);
  const byPid = new Map((existing ?? []).map((p) => [p.pokemon_id as string, p.id as string]));
  const missing = t.players.filter((p) => !byPid.has(p.pokemonId));
  if (missing.length) {
    const { data: created, error } = await supabase
      .from("players")
      .insert(missing.map((p) => ({ display_name: p.name || `Jugador ${p.pokemonId}`, pokemon_id: p.pokemonId })))
      .select("id, pokemon_id");
    if (error) return { error: error.message };
    for (const p of created ?? []) byPid.set(p.pokemon_id, p.id);
  }
  await supabase.from("event_players").upsert(
    t.players.map((p) => ({ event_id: eventId, player_id: byPid.get(p.pokemonId)!, checked_in: true, dropped: !!p.dropped })),
    { onConflict: "event_id,player_id" },
  );
  for (let n = 1; n <= t.rounds; n++) {
    const open = t.matches.some((m) => m.round === n && m.confirmed === false);
    const { data: round, error } = await supabase
      .from("rounds")
      .insert({ event_id: eventId, number: n, status: n === t.rounds && open ? "running" : "finished" })
      .select("id")
      .single();
    if (error) return { error: error.message };
    const ms = t.matches.filter((m) => m.round === n && byPid.has(m.p1));
    if (ms.length)
      await supabase.from("matches").insert(
        ms.map((m) => ({
          round_id: round.id,
          event_id: eventId,
          table_number: m.table || null,
          player1_id: byPid.get(m.p1)!,
          player2_id: m.p2 ? (byPid.get(m.p2) ?? null) : null,
          result: m.result,
          // Los archivos viejos no traen "confirmed": se toma como cargado si tiene resultado o es bye.
          confirmed: m.confirmed ?? (m.result !== null || !m.p2),
        })),
      );
  }
  await supabase
    .from("events")
    .update({ status: "running", total_rounds: t.rounds, tom_sanction_id: t.sanctionId })
    .eq("id", eventId);
  revalidatePath(`/panel/fechas/${eventId}`);
  const pending = t.matches.filter((m) => m.confirmed === false).length;
  return { ok: true, players: t.players.length, rounds: t.rounds, pending };
}

export async function setFounder(playerId: string, founder: boolean) {
  const { supabase } = await staff();
  const { error } = await supabase.from("players").update({ founder }).eq("id", playerId);
  if (error) return { error: error.message };
  revalidatePath(`/jugadores/${playerId}`);
  return { ok: true };
}
