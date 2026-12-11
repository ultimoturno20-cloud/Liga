import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { createClient } from "@/lib/supabase/server";
import { getEventsMatches } from "@/lib/data";
import { fmtDateShort } from "@/lib/format";
import { playerRecord } from "@/lib/stats";

// Imagen del top 8 de una fecha terminada, en formato vertical para Instagram y WhatsApp.

const asset = (f: string) => readFile(join(process.cwd(), "assets", f));
const assets = Promise.all([asset("ChakraPetch-Bold.ttf"), asset("ChakraPetch-SemiBold.ttf"), asset("logo-mark.png"), asset("logo-wordmark.png")]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RED = "#ff3b30";
const YEL = "#ffd23f";

export async function GET(_req: Request, ctx: RouteContext<"/compartir/[eventId]/top8">) {
  const { eventId } = await ctx.params;
  if (!UUID.test(eventId)) return new Response("No encontrado", { status: 404 });
  const supabase = await createClient();
  const { data: event } = await supabase
    .from("events")
    .select("id, number, starts_at, status, leagues(name, kind)")
    .eq("id", eventId)
    .maybeSingle();
  if (!event || event.status !== "finished") return new Response("La fecha todavía no terminó", { status: 404 });
  const league = event.leagues as unknown as { name: string; kind: "local" | "live" };

  const [{ data: eps }, { data: decks }, matches, [bold, semi, mark, wordmark]] = await Promise.all([
    supabase
      .from("event_players")
      .select("player_id, final_rank, players(display_name)")
      .eq("event_id", eventId)
      .not("final_rank", "is", null)
      .lte("final_rank", 8)
      .order("final_rank"),
    supabase.from("decklists").select("player_id, archetype").eq("event_id", eventId),
    getEventsMatches([eventId]),
    assets,
  ]);
  const { count } = await supabase.from("event_players").select("player_id", { count: "exact", head: true }).eq("event_id", eventId);
  const deckOf = new Map((decks ?? []).map((d) => [d.player_id, d.archetype as string]));
  const top = ((eps ?? []) as unknown as { player_id: string; final_rank: number; players: { display_name: string } }[]).map((p) => ({
    rank: p.final_rank,
    name: p.players.display_name,
    deck: deckOf.get(p.player_id),
    rec: playerRecord(matches, p.player_id).total,
  }));
  const src = (b: Buffer) => `data:image/png;base64,${b.toString("base64")}`;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#000", color: "#f3f3f5", fontFamily: "Chakra", padding: "56px 64px 48px", position: "relative" }}>
        {/* Brillo rojo de fondo */}
        <div style={{ position: "absolute", top: -260, right: -260, width: 760, height: 760, borderRadius: 760, background: "radial-gradient(circle, rgba(255,59,48,.35), rgba(255,59,48,0) 70%)", display: "flex" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={src(mark)} height={72} style={{ height: 72 }} />
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={src(wordmark)} height={48} style={{ height: 48 }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 36 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 28, fontWeight: 600, color: "#a3a3ad" }}>
            <div style={{ display: "flex", padding: "4px 16px", borderRadius: 40, border: `2px solid ${league.kind === "live" ? "#5ab0ff" : RED}`, color: league.kind === "live" ? "#5ab0ff" : RED }}>
              {league.kind === "live" ? "LIVE" : "LOCAL"}
            </div>
            <div style={{ display: "flex" }}>Fecha {event.number} · {fmtDateShort(event.starts_at)} · {count ?? top.length} jugadores</div>
          </div>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 700, lineHeight: 1.05, marginTop: 12 }}>{league.name}</div>
          <div style={{ display: "flex", fontSize: 96, fontWeight: 700, lineHeight: 1, color: RED, letterSpacing: -2 }}>TOP {top.length}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 28, flexGrow: 1 }}>
          {top.map((p) => (
            <div
              key={p.rank}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 24,
                padding: p.rank === 1 ? "16px 28px" : "10px 28px",
                borderRadius: 22,
                background: p.rank === 1 ? "linear-gradient(120deg, #3a1714, #18181d 70%)" : "#121216",
                border: `2px solid ${p.rank === 1 ? YEL : "#25252c"}`,
              }}
            >
              <div style={{ display: "flex", width: 70, fontSize: p.rank === 1 ? 56 : 42, fontWeight: 700, color: p.rank <= 3 ? YEL : "#a3a3ad" }}>{p.rank}</div>
              <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, minWidth: 0 }}>
                <div style={{ display: "flex", fontSize: p.rank === 1 ? 42 : 32, fontWeight: 700, lineHeight: 1.1 }}>{p.name}</div>
                {p.deck && <div style={{ display: "flex", fontSize: 22, fontWeight: 600, color: "#a3a3ad" }}>{p.deck}</div>}
              </div>
              <div style={{ display: "flex", fontSize: 32, fontWeight: 600, color: "#a3a3ad" }}>
                {p.rec.wins}-{p.rec.losses}-{p.rec.ties}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 24, fontSize: 26, fontWeight: 600, color: "#a3a3ad" }}>
          <div style={{ display: "flex" }}>Resultados y tabla en</div>
          <div style={{ display: "flex", color: "#f3f3f5" }}>liga.ultimoturno.app</div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1350,
      fonts: [
        { name: "Chakra", data: bold, weight: 700, style: "normal" },
        { name: "Chakra", data: semi, weight: 600, style: "normal" },
      ],
      headers: { "Cache-Control": "public, max-age=300" },
    },
  );
}
