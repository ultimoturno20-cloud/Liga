import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pushConfigured, sendPushes, type PushMessage, type PushSub } from "./push";
import { suggestedRounds } from "./swiss";
import type { TomTournament } from "./tom";
import { planTomSync, type DbMatch, type FileMatch } from "./tomSync";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

/**
 * Sincroniza una fecha con un .tdf de TOM (se puede llamar varias veces durante el torneo).
 * Lo usan el Panel (con la sesión del organizador) y la subida automática desde la PC del local.
 */
export async function syncTomEvent(supabase: Db, eventId: string, t: TomTournament) {
  const { data: ev } = await supabase
    .from("events")
    .select("id, league_id, status, total_rounds, round_minutes, tom_sanction_id")
    .eq("id", eventId)
    .single();
  if (!ev) return { error: "Fecha inexistente" };
  if (ev.status === "finished") return { error: "La fecha ya está cerrada." };
  const { data: dbRounds } = await supabase.from("rounds").select("id, number").eq("event_id", eventId);
  const roundId = new Map((dbRounds ?? []).map((r) => [r.number as number, r.id as string]));
  if (roundId.size && !ev.tom_sanction_id) {
    return { error: "Esta fecha se jugó con la web, no con TOM. Para importar un torneo de TOM usá una fecha nueva." };
  }
  if (ev.tom_sanction_id && t.sanctionId && ev.tom_sanction_id !== t.sanctionId) {
    return { error: `Este archivo es de otro torneo (${t.sanctionId}). La fecha está vinculada al torneo ${ev.tom_sanction_id}.` };
  }

  // Jugadores: se buscan por Player ID; los que no existen se crean sin cuenta.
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
  const { error: epErr } = await supabase.from("event_players").upsert(
    t.players.map((p) => ({ event_id: eventId, player_id: byPid.get(p.pokemonId)!, checked_in: true, dropped: !!p.dropped })),
    { onConflict: "event_id,player_id" },
  );
  if (epErr) return { error: epErr.message };

  // Partidas de la base y del archivo, por ronda.
  const { data: dbMatches } = await supabase
    .from("matches")
    .select("id, round_id, table_number, player1_id, player2_id, result, confirmed")
    .eq("event_id", eventId);
  const numberOf = new Map([...roundId.entries()].map(([n, id]) => [id, n]));
  const db = new Map<number, DbMatch[]>();
  for (const m of dbMatches ?? []) {
    const n = numberOf.get(m.round_id)!;
    db.set(n, [...(db.get(n) ?? []), { id: m.id, table: m.table_number, p1: m.player1_id, p2: m.player2_id, result: m.result, confirmed: m.confirmed }]);
  }
  const file = new Map<number, FileMatch[]>();
  for (const m of t.matches) {
    const p1 = byPid.get(m.p1);
    if (!p1) continue;
    const p2 = m.p2 ? (byPid.get(m.p2) ?? null) : null;
    file.set(m.round, [...(file.get(m.round) ?? []), { table: m.table, p1, p2, result: m.result, confirmed: m.confirmed ?? (m.result !== null || !p2) }]);
  }

  const plans = planTomSync(db, file);
  const last = Math.max(0, ...file.keys());
  const total = Math.max(ev.total_rounds ?? 0, last, suggestedRounds(t.players.length));
  let created = 0;
  let updated = 0;
  let newRound: { number: number; pairs: FileMatch[] } | null = null;
  for (const plan of plans) {
    const open = (file.get(plan.number) ?? []).some((m) => !m.confirmed);
    const status = plan.number === last && open ? "running" : "finished";
    let rid = roundId.get(plan.number);
    if (plan.create) {
      const endsAt = status === "running" ? new Date(Date.now() + ev.round_minutes * 60000).toISOString() : null;
      const { data: r, error } = await supabase
        .from("rounds")
        .insert({ event_id: eventId, number: plan.number, status, ends_at: endsAt })
        .select("id")
        .single();
      if (error) return { error: error.message };
      rid = r.id as string;
      created++;
      if (status === "running") newRound = { number: plan.number, pairs: plan.insert };
    } else {
      await supabase.from("rounds").update({ status }).eq("id", rid!);
    }
    if (plan.replace) await supabase.from("matches").delete().eq("round_id", rid!);
    if (plan.insert.length) {
      const { error } = await supabase.from("matches").insert(
        plan.insert.map((m) => ({
          round_id: rid,
          event_id: eventId,
          table_number: m.table,
          player1_id: m.p1,
          player2_id: m.p2,
          result: m.result,
          confirmed: m.confirmed,
        })),
      );
      if (error) return { error: error.message };
      if (!plan.create) updated += plan.insert.length;
    }
    for (const u of plan.update) {
      await supabase.from("matches").update({ table_number: u.table, result: u.result, confirmed: u.confirmed }).eq("id", u.id);
      updated++;
    }
  }
  await supabase
    .from("events")
    .update({ status: "running", total_rounds: total, tom_sanction_id: t.sanctionId ?? ev.tom_sanction_id ?? "tom" })
    .eq("id", eventId);

  // Avisos al celular si apareció una ronda nueva en juego.
  let sent = 0;
  if (newRound) {
    const { data: ps } = await supabase.from("players").select("id, display_name, profile_id").in("id", [...byPid.values()]);
    sent = await notifyRound(supabase, {
      leagueId: ev.league_id,
      number: newRound.number,
      total,
      minutes: ev.round_minutes,
      pairs: newRound.pairs,
      names: new Map((ps ?? []).map((p) => [p.id, { name: p.display_name, profile: p.profile_id }])),
    });
  }
  const pending = [...file.values()].flat().filter((m) => !m.confirmed).length;
  return { ok: true as const, players: t.players.length, rounds: last, created, updated, pending, sent };
}

/** Avisa a cada jugador su mesa y rival. Devuelve cuántos avisos salieron. */
export async function notifyRound(
  supabase: Db,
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

