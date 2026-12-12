import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashStoreToken } from "@/lib/storeToken";
import { parseTdf } from "@/lib/tom";
import { syncTomEvent } from "@/lib/tomImport";

// Subida automática del .tdf de TOM desde la PC del local (programa "Último Turno – TOM").
// Se autentica con un código generado en el Panel: Authorization: Bearer ut_...

const MAX_BYTES = 3 * 1024 * 1024;
const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status });

async function auth(request: Request) {
  const admin = createAdminClient();
  if (!admin) return { fail: json(503, { error: "La web todavía no tiene configurada la clave para recibir archivos." }) };
  const m = /^Bearer\s+(ut_[A-Za-z0-9_-]{20,})\s*$/.exec(request.headers.get("authorization") ?? "");
  if (!m) return { fail: json(401, { error: "Falta el código del local." }) };
  const { data: token } = await admin
    .from("store_tokens")
    .select("id, label, revoked_at")
    .eq("token_hash", hashStoreToken(m[1]))
    .maybeSingle();
  if (!token || token.revoked_at) return { fail: json(401, { error: "El código del local no es válido o fue revocado." }) };
  return { admin, token };
}

/** Para que el programa compruebe el código al configurarlo. */
export async function GET(request: Request) {
  const a = await auth(request);
  if ("fail" in a) return a.fail;
  return json(200, { ok: true, label: a.token.label });
}

export async function POST(request: Request) {
  const a = await auth(request);
  if ("fail" in a) return a.fail;
  const { admin, token } = a;

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return json(413, { error: "El archivo es demasiado grande." });
  const raw = await request.text();
  if (raw.length > MAX_BYTES) return json(413, { error: "El archivo es demasiado grande." });

  let t;
  try {
    t = parseTdf(raw);
  } catch (e) {
    return json(422, { error: (e as Error).message });
  }
  if (!t.sanctionId) return json(422, { error: "El torneo no tiene Sanction ID en TOM." });
  if (!t.players.length) return json(200, { ok: true, skipped: true, message: "Todavía no hay jugadores cargados en TOM." });

  // 1) La fecha que ya está vinculada a este torneo.
  const { data: linked } = await admin
    .from("events")
    .select("id, status, number, leagues(name)")
    .eq("tom_sanction_id", t.sanctionId)
    .order("starts_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  let event = linked;
  if (event?.status === "finished") {
    return json(200, { ok: true, skipped: true, message: "La fecha de este torneo ya está cerrada en la web." });
  }

  // 2) Si no, la fecha de hoy de una liga Local que todavía no empezó a jugarse.
  if (!event) {
    const now = Date.now();
    const { data: candidates } = await admin
      .from("events")
      .select("id, status, number, starts_at, tom_sanction_id, leagues!inner(name, kind), rounds(id)")
      .eq("leagues.kind", "local")
      .neq("status", "finished")
      .is("tom_sanction_id", null)
      .gte("starts_at", new Date(now - 18 * 3600e3).toISOString())
      .lte("starts_at", new Date(now + 18 * 3600e3).toISOString());
    const free = (candidates ?? [])
      .filter((e) => !(e.rounds as unknown[]).length)
      .sort((x, y) => Math.abs(Date.parse(x.starts_at) - now) - Math.abs(Date.parse(y.starts_at) - now));
    event = free[0] ?? null;
  }
  if (!event) {
    return json(404, {
      error: "No encontré una fecha de hoy en una liga Local. Creala en el Panel y el archivo se sube solo en el próximo guardado.",
    });
  }

  const r = await syncTomEvent(admin, event.id, t);
  await admin.from("store_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", token.id);
  if ("error" in r) return json(409, { error: r.error });

  revalidatePath(`/panel/fechas/${event.id}`);
  const league = (event.leagues as unknown as { name: string } | null)?.name ?? "Liga";
  return json(200, {
    ok: true,
    event: { id: event.id, number: event.number, league },
    players: r.players,
    round: r.rounds,
    created: r.created,
    updated: r.updated,
    pending: r.pending,
    sent: r.sent,
    message: `${league} · Fecha ${event.number}: ronda ${r.rounds}, ${r.pending} partidas sin resultado.`,
  });
}
