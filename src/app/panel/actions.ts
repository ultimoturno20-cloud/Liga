"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { eventStandings, getCurrentUser, getEventSnapshot, toMatchLike } from "@/lib/data";
import { pairNextRound, suggestedRounds, type Result } from "@/lib/swiss";
import type { TomStanding, TomTournament } from "@/lib/tom";
import { reviewClose, type CloseReview } from "@/lib/closeReview";
import { checkinNotice, newEventNotice, resultNotices } from "@/lib/notices";
import { byPlayerToProfile, pushToAll, pushToProfiles } from "@/lib/notify";
import { notifyRound, syncTomEvent } from "@/lib/tomImport";
import { hashStoreToken, newStoreToken } from "@/lib/storeToken";
import { parseCapacity, parseFee } from "@/lib/registration";
import type { PayMethod } from "@/lib/payments";
import { checkPrizes, eventPrizes } from "@/lib/prizes";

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
    attendance_points: Math.min(10, Math.max(0, intOrNull(f.get("attendance_points")) ?? 1)),
    credit_prizes: nums(f.get("credit_prizes")),
    season_prizes: nums(f.get("season_prizes")).map((n) => Math.max(0, n)),
    capacity: intOrNull(f.get("capacity")),
    payment_alias: str(f.get("payment_alias")).slice(0, 60) || null,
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
  const capacity = parseCapacity(str(f.get("capacity")));
  const fee = parseFee(str(f.get("entry_fee")));
  if (capacity !== null && typeof capacity === "object") throw new Error(capacity.error);
  if (typeof fee === "object") throw new Error(fee.error);
  const { data: ev, error } = await supabase
    .from("events")
    .insert({
      league_id: leagueId,
      number: (last?.number ?? 0) + 1,
      starts_at: arTime(f.get("starts_at")),
      round_minutes: Number(f.get("round_minutes")) || 50,
      capacity,
      entry_fee: fee,
    })
    .select("id, number, starts_at, leagues(name)")
    .single();
  if (error) throw new Error(error.message);
  revalidatePath(`/panel/ligas/${leagueId}`);
  revalidatePath(`/ligas/${leagueId}`);
  if (f.get("notify") === "on") {
    const leagueName = (ev.leagues as unknown as { name: string } | null)?.name ?? "Ultimo Turno";
    await pushToAll(supabase, newEventNotice({ id: ev.id, leagueId, leagueName, number: ev.number, startsAt: ev.starts_at }));
  }
}

/** Borra una fecha creada por error (no si ya terminó) y corre la numeración de las siguientes. */
export async function deleteEvent(eventId: string) {
  const { supabase } = await staff();
  const { data: ev } = await supabase.from("events").select("league_id, number, status").eq("id", eventId).maybeSingle();
  if (!ev) return { error: "Esa fecha ya no existe." };
  if (ev.status === "finished") return { error: "Ya terminó: no se puede borrar." };
  const { error } = await supabase.from("events").delete().eq("id", eventId);
  if (error) return { error: error.message };
  const { data: later } = await supabase
    .from("events")
    .select("id, number")
    .eq("league_id", ev.league_id)
    .gt("number", ev.number)
    .order("number");
  for (const e of later ?? []) await supabase.from("events").update({ number: e.number - 1 }).eq("id", e.id);
  revalidatePath(`/panel/ligas/${ev.league_id}`);
  revalidatePath(`/ligas/${ev.league_id}`);
  return { ok: true as const };
}

export async function setEventStatus(eventId: string, status: "scheduled" | "checkin") {
  const { supabase } = await staff();
  const { data: ev } = await supabase
    .from("events")
    .update({ status })
    .eq("id", eventId)
    .neq("status", status)
    .select("id, number, league_id, leagues(name)")
    .maybeSingle();
  revalidatePath(`/panel/fechas/${eventId}`);
  // Aviso solo la primera vez que se abre el check-in.
  if (ev && status === "checkin") {
    const leagueName = (ev.leagues as unknown as { name: string } | null)?.name ?? "Ultimo Turno";
    const sent = await pushToAll(supabase, checkinNotice({ id: ev.id, leagueId: ev.league_id, leagueName, number: ev.number }));
    return { ok: true as const, sent };
  }
  return { ok: true as const, sent: 0 };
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

export async function confirmMatch(matchId: string, result: Result) {
  const { supabase } = await staff();
  const { error } = await supabase.rpc("confirm_result", { p_match: matchId, p_result: result });
  if (error) return { error: error.message };
  return { ok: true };
}

/** Qué falta, qué conviene mirar y el top 8 que va a quedar si se cierra la fecha ahora. No cambia nada. */
export async function reviewCloseEvent(eventId: string): Promise<CloseReview | { error: string }> {
  const { supabase } = await staff();
  const [snap, { data: ev }, { data: file }, { data: users, error: usersErr }] = await Promise.all([
    getEventSnapshot(eventId),
    supabase.from("events").select("status, total_rounds, tom_sanction_id, credit_prizes, leagues(credit_prizes, top_cut)").eq("id", eventId).maybeSingle(),
    supabase.from("event_tom_files").select("received_at, standings").eq("event_id", eventId).maybeSingle(),
    supabase.rpc("staff_users").select("player_id, pokemon_id").not("pokemon_id", "is", null),
  ]);
  if (!ev) return { error: "Fecha inexistente" };
  if (usersErr) return { error: usersErr.message };
  if (ev.status === "finished") return { error: "La fecha ya está cerrada." };
  const league = ev.leagues as unknown as { credit_prizes: number[]; top_cut: number } | null;
  return reviewClose({
    table: eventStandings(snap),
    matches: toMatchLike(snap.matches, snap.rounds),
    totalRounds: ev.total_rounds,
    prizes: eventPrizes(ev.credit_prizes, league?.credit_prizes),
    topCut: league?.top_cut ?? 0,
    fromTom: !!ev.tom_sanction_id,
    tom: file ? { receivedAt: file.received_at, standings: file.standings as TomStanding[] } : null,
    pokemonIds: new Map(((users ?? []) as { player_id: string; pokemon_id: string }[]).map((p) => [p.player_id, p.pokemon_id])),
  });
}

/** `reviewed` es lo que vio el organizador en la revisión: si cambió el orden o los créditos, no se cierra. */
export async function closeEvent(eventId: string, reviewed?: Pick<CloseReview, "order" | "prizes">) {
  const { user, supabase } = await staff();
  const snap = await getEventSnapshot(eventId);
  if (snap.matches.some((m) => m.player2_id && !m.confirmed)) return { error: "Hay resultados sin confirmar." };
  const { data: ev } = await supabase.from("events").select("*, leagues(credit_prizes)").eq("id", eventId).single();
  if (!ev) return { error: "Fecha inexistente" };
  if (ev.status === "finished") return { error: "La fecha ya está cerrada." };
  const prizes = eventPrizes(ev.credit_prizes, ev.leagues?.credit_prizes);
  if (reviewed && reviewed.prizes.join() !== prizes.join()) {
    return { error: "Los créditos por puesto cambiaron. Revisá la fecha de nuevo antes de cerrar." };
  }
  const table = eventStandings(snap);
  if (reviewed && reviewed.order.join() !== table.map((r) => r.id).join()) {
    return { error: "La tabla cambió mientras la revisabas. Revisala de nuevo antes de cerrar." };
  }
  for (const [i, r] of table.entries()) {
    await supabase.from("event_players").update({ final_rank: i + 1 }).eq("event_id", eventId).eq("player_id", r.id);
  }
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
  const notices = resultNotices(
    { id: eventId, leagueId: ev.league_id, number: ev.number },
    table,
    new Map(tx.map((t) => [t.player_id, t.amount])),
  );
  const sent = await pushToProfiles(supabase, await byPlayerToProfile(supabase, notices));
  return { ok: true as const, credited: tx.length, sent };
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
  revalidatePath("/panel", "layout");
  revalidatePath("/creditos");
}

/** Carga jugadores, rondas y resultados de un archivo de TOM en una fecha. */
export async function importTom(eventId: string, t: TomTournament) {
  const { supabase } = await staff();
  const r = await syncTomEvent(supabase, eventId, t, { asStaff: true });
  if ("ok" in r) revalidatePath(`/panel/fechas/${eventId}`);
  return r;
}

export async function setFounder(playerId: string, founder: boolean) {
  const { supabase } = await staff();
  const { error } = await supabase.from("players").update({ founder }).eq("id", playerId);
  if (error) return { error: error.message };
  revalidatePath(`/jugadores/${playerId}`);
  return { ok: true };
}

export async function createStoreToken(label: string) {
  const { user, supabase } = await staff();
  const name = label.trim().slice(0, 60) || "PC del local";
  const token = newStoreToken();
  const { error } = await supabase.from("store_tokens").insert({ label: name, token_hash: hashStoreToken(token), created_by: user.id });
  if (error) return { error: error.message };
  revalidatePath("/panel/pc");
  return { ok: true as const, token };
}

export async function revokeStoreToken(id: string) {
  const { supabase } = await staff();
  const { error } = await supabase.from("store_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/panel/pc");
  return { ok: true as const };
}

export type ProductInput = {
  id?: string;
  name: string;
  description: string;
  kind: "sealed" | "single";
  category: string;
  price: number;
  stock: number | null;
  image_path: string | null;
  active: boolean;
  sort: number;
};

/** Crea o edita un producto del catálogo de canje. */
export async function saveProduct(p: ProductInput) {
  const { supabase } = await staff();
  const row = {
    name: p.name.replace(/\s+/g, " ").trim(),
    description: p.description.trim() || null,
    kind: p.kind === "single" ? "single" : "sealed",
    category: p.category.replace(/\s+/g, " ").trim() || "Otros",
    price: Math.round(p.price),
    stock: p.stock === null || Number.isNaN(p.stock) ? null : Math.max(0, Math.round(p.stock)),
    image_path: p.image_path,
    active: p.active,
    sort: Math.round(p.sort) || 0,
  };
  if (row.name.length < 2) return { error: "Poné un nombre." };
  if (!(row.price > 0)) return { error: "El precio tiene que ser mayor a 0." };
  const q = p.id ? supabase.from("products").update(row).eq("id", p.id) : supabase.from("products").insert(row);
  const { error } = await q;
  if (error) return { error: error.message };
  revalidatePath("/panel/catalogo");
  revalidatePath("/catalogo");
  return { ok: true as const };
}

/** Entregar o rechazar un pedido de canje (al rechazar se devuelven los créditos). */
export async function resolveRedemption(id: string, status: "delivered" | "rejected", note?: string) {
  const { supabase } = await staff();
  const { error } = await supabase.rpc("resolve_redemption", { p_id: id, p_status: status, p_note: note ?? null });
  if (error) return { error: error.message };
  revalidatePath("/panel/catalogo");
  revalidatePath("/catalogo");
  revalidatePath("/creditos");
  return { ok: true as const };
}

/** Cupo, precio y si la inscripción online está abierta. Si se agranda el cupo, entra la lista de espera. */
export async function saveRegistrationSettings(eventId: string, input: { capacity: string; fee: string; open: boolean }) {
  const { supabase } = await staff();
  const capacity = parseCapacity(input.capacity);
  if (capacity !== null && typeof capacity === "object") return { error: capacity.error };
  const fee = parseFee(input.fee);
  if (typeof fee === "object") return { error: fee.error };
  const { data: ev, error } = await supabase
    .from("events")
    .update({ capacity, entry_fee: fee, registration_open: input.open })
    .eq("id", eventId)
    .select("league_id")
    .single();
  if (error) return { error: error.message };
  revalidatePath(`/panel/fechas/${eventId}`);
  revalidatePath(`/ligas/${ev.league_id}`);
  return { ok: true as const };
}

/** Créditos por puesto propios de la fecha. null = volver a usar los de la liga. */
export async function saveEventPrizes(eventId: string, prizes: number[] | null) {
  const { supabase } = await staff();
  const bad = checkPrizes(prizes);
  if (bad) return bad;
  const { data, error } = await supabase
    .from("events")
    .update({ credit_prizes: prizes })
    .eq("id", eventId)
    .neq("status", "finished")
    .select("id")
    .maybeSingle();
  if (error) return { error: error.message };
  if (!data) return { error: "La fecha ya está cerrada: los créditos no se pueden cambiar." };
  revalidatePath(`/panel/fechas/${eventId}`);
  return { ok: true as const };
}

/** Marca una inscripción como paga (transferencia confirmada o efectivo) o la desmarca. */
export async function setRegistrationPaid(eventId: string, playerId: string, paid: boolean, fee: number) {
  const { supabase } = await staff();
  const { data: r } = await supabase.from("event_registrations").select("payment, paid").eq("event_id", eventId).eq("player_id", playerId).maybeSingle();
  if (!r) return { error: "Esa inscripción ya no existe." };
  if (r.payment === "credits" && r.paid) return { error: "Se pagó con créditos: para devolverlos, dalo de baja." };
  const { error } = await supabase
    .from("event_registrations")
    .update({ paid, paid_amount: paid ? fee : 0, updated_at: new Date().toISOString() })
    .eq("event_id", eventId)
    .eq("player_id", playerId);
  if (error) return { error: error.message };
  revalidatePath(`/panel/fechas/${eventId}`);
  return { ok: true as const };
}

/** Marca la entrada de cualquier jugador de la fecha (anotado online o no) como paga, o la desmarca con null. */
export async function setEntryPayment(eventId: string, playerId: string, method: PayMethod | null): Promise<{ error?: string; ok?: true }> {
  const { supabase } = await staff();
  const { error } = await supabase.rpc("set_entry_payment", { p_event: eventId, p_player: playerId, p_method: method });
  if (error) return { error: error.message };
  revalidatePath(`/panel/fechas/${eventId}`, "layout");
  return { ok: true };
}

/** Da de baja una inscripción (devuelve créditos si pagó con créditos y sube al primero en espera). */
export async function cancelRegistration(eventId: string, playerId: string) {
  const { supabase } = await staff();
  const { error } = await supabase.rpc("cancel_registration", { p_event: eventId, p_player: playerId });
  if (error) return { error: error.message };
  revalidatePath(`/panel/fechas/${eventId}`);
  return { ok: true as const };
}

/** Pasa inscriptos al check-in de la fecha: uno (si llegó) o todos los anotados. */
export async function checkInRegistered(eventId: string, playerId?: string) {
  const { supabase } = await staff();
  let q = supabase.from("event_registrations").select("player_id").eq("event_id", eventId).eq("status", "registered");
  if (playerId) q = q.eq("player_id", playerId);
  const { data } = await q;
  const rows = (data ?? []).map((r) => ({ event_id: eventId, player_id: r.player_id as string, checked_in: true }));
  if (!rows.length) return { error: "No hay inscriptos para pasar." };
  const { error } = await supabase.from("event_players").upsert(rows, { onConflict: "event_id,player_id" });
  if (error) return { error: error.message };
  revalidatePath(`/panel/fechas/${eventId}`);
  return { ok: true as const, count: rows.length };
}

/** Une la cuenta de un jugador con un jugador sin cuenta (importado de TOM) y lleva a la ficha que queda. */
export async function linkPlayer(accountPlayerId: string, unlinkedId: string) {
  const { supabase } = await staff();
  const { data, error } = await supabase.rpc("staff_link_player", { p_account_player: accountPlayerId, p_unlinked: unlinkedId });
  if (error) return { error: error.message };
  revalidatePath("/panel", "layout");
  revalidatePath("/creditos");
  redirect(`/panel/usuarios/${data as string}`);
}

/** Descarta una sugerencia de cuentas duplicadas (o la vuelve a mostrar). No cambia a los jugadores. */
export async function dismissDuplicate(accountPlayerId: string, unlinkedId: string, dismissed: boolean) {
  const { supabase } = await staff();
  const pair = { account_player_id: accountPlayerId, unlinked_player_id: unlinkedId };
  const { error } = dismissed
    ? await supabase.from("duplicate_dismissals").upsert(pair, { onConflict: "account_player_id,unlinked_player_id", ignoreDuplicates: true })
    : await supabase.from("duplicate_dismissals").delete().match(pair);
  if (error) return { error: "No pudimos guardarlo. Probá de nuevo." };
  revalidatePath("/panel", "layout");
  return { ok: true as const };
}

// El organizador carga o corrige la lista de cualquier jugador, también con la fecha terminada.
export async function saveDecklistAdmin(eventId: string, playerId: string, archetype: string, list: string) {
  const { supabase } = await staff();
  const a = archetype.trim().replace(/\s+/g, " ");
  if (!playerId) return { error: "Elegí el jugador" };
  if (!a) return { error: "Poné el nombre del mazo" };
  if (a.length > 60) return { error: "El nombre del mazo es muy largo" };
  if (list.length > 6000) return { error: "La lista es muy larga" };
  const { error } = await supabase.from("decklists").upsert(
    { event_id: eventId, player_id: playerId, archetype: a, list: list.trim() || null, updated_at: new Date().toISOString() },
    { onConflict: "event_id,player_id" },
  );
  if (error) return { error: error.message };
  revalidateDecks(eventId, playerId);
  return { ok: true as const };
}

export async function deleteDecklistAdmin(eventId: string, playerId: string) {
  const { supabase } = await staff();
  const { error } = await supabase.from("decklists").delete().eq("event_id", eventId).eq("player_id", playerId);
  if (error) return { error: error.message };
  revalidateDecks(eventId, playerId);
  return { ok: true as const };
}

function revalidateDecks(eventId: string, playerId: string) {
  revalidatePath(`/panel/fechas/${eventId}`);
  revalidatePath(`/jugadores/${playerId}`);
  revalidatePath("/ligas/[id]/mazos", "page");
}
