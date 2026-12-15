import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { requireStaff } from "@/lib/data";
import { defaultTag, flyerDate, parseFlyerOptions } from "@/lib/flyer";
import { createClient } from "@/lib/supabase/server";

// Flyer de Instagram (historia 1080×1920) para anunciar una fecha. Fecha y hora salen de la fecha creada en el Panel;
// costo, lugar y premios llegan por la URL desde el formulario del Panel.

const asset = (f: string) => readFile(join(process.cwd(), "assets", f));
const assets = Promise.all([asset("Anton-Regular.woff"), asset("BebasNeue-Regular.woff"), asset("logo-full.jpg")]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RED = "#e3001b";
const RED2 = "#ff2a3d";
const YEL = "#ffd400";
const PINK = "#ff3fd8";
const GREEN = "#3dffa0";
const INK = "#1a0005";

// Achica la letra cuando el texto es largo, para que no se salga del recuadro.
const fit = (text: string, base: number, room: number) => Math.min(base, Math.floor(room / Math.max(1, text.length)));

const Star = ({ x, y, s, c }: { x: number; y: number; s: number; c: string }) => (
  <svg style={{ position: "absolute", left: x, top: y }} width={s} height={s} viewBox="0 0 24 24">
    <path fill={c} d="M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0z" />
  </svg>
);

const STARS: [number, number, number, string][] = [
  [58, 48, 24, "#fff"], [973, 23, 35, PINK], [24, 414, 32, "#fff"], [1013, 423, 34, YEL], [18, 748, 24, YEL], [1029, 744, 33, YEL],
  [7, 1039, 23, YEL], [1038, 1038, 24, PINK], [14, 1484, 23, YEL], [1021, 1481, 38, "#fff"], [120, 1880, 40, PINK], [506, 1888, 29, YEL], [889, 1891, 23, "#fff"],
];

const Pill = ({ label, value, unit, color, labelColor, icon }: { label: string; value: string; unit?: string; color: string; labelColor: string; icon: ReactNode }) => (
  <div style={{ flex: 1, height: 170, borderRadius: 28, background: "rgba(20,0,8,.88)", border: `4px solid ${color}`, boxShadow: `0 0 35px ${color}88`, display: "flex", alignItems: "center", padding: "0 30px", gap: 24 }}>
    {icon}
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", fontFamily: "Bebas", fontSize: 46, letterSpacing: 3, color: labelColor, lineHeight: 1 }}>{label}</div>
      <div style={{ display: "flex", alignItems: "baseline", fontSize: fit(value, 78, 470), lineHeight: 1.05, color: color === RED2 ? "#fff" : color }}>
        {value}
        {unit && <span style={{ fontSize: 48, marginLeft: 12 }}>{unit}</span>}
      </div>
    </div>
  </div>
);

export async function GET(req: Request, ctx: RouteContext<"/panel/fechas/[id]/flyer">) {
  await requireStaff();
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new Response("No encontrado", { status: 404 });
  const supabase = await createClient();
  const { data: event } = await supabase.from("events").select("id, number, starts_at").eq("id", id).maybeSingle();
  if (!event) return new Response("No encontrado", { status: 404 });

  const url = new URL(req.url);
  const o = parseFlyerOptions(url.searchParams);
  const d = flyerDate(event.starts_at);
  const tag = o.etiqueta || defaultTag(d.weekday);
  const [anton, bebas, logo] = await assets;
  const logoSrc = `data:image/jpeg;base64,${logo.toString("base64")}`;
  const download = url.searchParams.get("descargar") === "1";
  const prizes = [o.premio1, o.premio2].filter(Boolean);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Anton", color: "#fff",
          backgroundColor: "#0c0008",
          backgroundImage: [
            "radial-gradient(ellipse 700px 420px at 50% 210px, rgba(255,120,0,.28), transparent 70%)",
            "radial-gradient(ellipse 900px 700px at 50% 1000px, rgba(200,0,30,.35), transparent 70%)",
            "radial-gradient(ellipse 800px 500px at 50% 1750px, rgba(170,0,160,.30), transparent 70%)",
            "linear-gradient(180deg, #0a0004 0%, #14000a 45%, #0c0010 100%)",
          ].join(", "),
        }}
      >
        {/* Viñeta oscura en los bordes */}
        <div style={{ position: "absolute", inset: 0, display: "flex", boxShadow: "inset 0 0 180px 40px rgba(0,0,0,.85)" }} />
        {STARS.map(([x, y, s, c], i) => <Star key={i} x={x} y={y} s={s} c={c} />)}

        {/* Cartel de arriba */}
        <div style={{ position: "absolute", top: 40, left: 0, width: 1080, display: "flex", justifyContent: "center" }}>
          <div style={{ display: "flex", background: YEL, color: INK, fontSize: 60, letterSpacing: 3, padding: "6px 48px 4px", border: "4px solid #fff", transform: "rotate(-3deg)", boxShadow: `0 0 40px rgba(255,212,0,.6), 8px 8px 0 ${RED}` }}>
            {tag}
          </div>
        </div>

        {/* Título */}
        <div style={{ position: "absolute", top: 190, left: 0, width: 1080, display: "flex", justifyContent: "center" }}>
          <div
            style={{
              display: "flex", fontSize: fit(o.titulo, 150, 1700), lineHeight: 1.1, letterSpacing: 2,
              backgroundImage: "linear-gradient(180deg, #fff6c2 0%, #ffd400 45%, #ff8a00 75%, #c2410c 100%)",
              backgroundClip: "text", color: "transparent",
            }}
          >
            {o.titulo}
          </div>
        </div>

        {/* Logos */}
        <div style={{ position: "absolute", top: 410, left: 0, width: 1080, height: 360, display: "flex", alignItems: "center", justifyContent: "center", gap: 40 }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={logoSrc} width={o.junto ? 560 : 640} height={o.junto ? 315 : 360} style={{ borderRadius: 60, boxShadow: "0 0 50px 30px #000" }} />
          {o.junto && (
            <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
              <div style={{ width: 96, height: 96, borderRadius: 96, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 62, background: "radial-gradient(#ff2a3d, #9a0012)", boxShadow: "0 0 0 5px #fff, 0 0 0 12px rgba(255,212,0,.9), 0 0 60px 18px rgba(255,30,50,.9)" }}>X</div>
              <div style={{ display: "flex", width: 260, fontSize: fit(o.junto, 64, 520), lineHeight: 1.05, color: "#fff", textShadow: "0 0 24px rgba(80,160,255,.9)" }}>{o.junto}</div>
            </div>
          )}
        </div>

        {/* Fecha */}
        <div
          style={{
            position: "absolute", top: 780, left: 60, width: 960, height: 250, borderRadius: 34, display: "flex", alignItems: "center", justifyContent: "center", gap: 40,
            backgroundImage: "linear-gradient(135deg, #e3001b 0%, #a00016 55%, #5c000e 100%)",
            boxShadow: "0 0 0 5px #ffd400, 0 0 70px rgba(255,30,50,.65)",
          }}
        >
          <div style={{ display: "flex", fontSize: 222, lineHeight: 1, textShadow: `10px 10px 0 ${INK}`, marginTop: 10 }}>{d.day}</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 72, lineHeight: 1, color: YEL, textShadow: `6px 6px 0 ${INK}`, letterSpacing: 2 }}>{d.weekday}</div>
            <div style={{ display: "flex", fontSize: fit(d.month, 96, 860), lineHeight: 1.05, textShadow: `6px 6px 0 ${INK}`, letterSpacing: 2 }}>{d.month}</div>
          </div>
        </div>

        {/* Check-in y costo */}
        <div style={{ position: "absolute", top: 1055, left: 60, width: 960, display: "flex", gap: 28 }}>
          <Pill
            label="CHECK-IN" value={d.time} unit="HS" color={RED2} labelColor="#ff8f9a"
            icon={<svg width="74" height="74" viewBox="0 0 24 24" fill="none" stroke={RED2} strokeWidth="2.4" strokeLinecap="round"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>}
          />
          {o.costo && (
            <Pill
              label="COSTO" value={o.costo} color={YEL} labelColor="#ffe36b"
              icon={<svg width="74" height="74" viewBox="0 0 24 24" fill="none" stroke={YEL} strokeWidth="2.4" strokeLinecap="round"><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6" /><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" /></svg>}
            />
          )}
        </div>

        {/* Lugar */}
        {o.lugar && (
          <div style={{ position: "absolute", top: o.proxies ? 1250 : 1320, left: 60, width: 960, height: 112, borderRadius: 60, background: "#fff", color: INK, display: "flex", alignItems: "center", justifyContent: "center", gap: 22, fontSize: fit(o.lugar, 66, 1500), letterSpacing: 1, boxShadow: "0 0 45px rgba(255,255,255,.35)" }}>
            <svg width="62" height="62" viewBox="0 0 24 24" fill={RED}><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" /></svg>
            {o.lugar}
          </div>
        )}

        {/* Proxies */}
        {o.proxies && (
          <div style={{ position: "absolute", top: 1385, left: 60, width: 960, height: 100, borderRadius: 24, border: `4px dashed ${GREEN}`, background: "rgba(0,60,35,.55)", boxShadow: "0 0 35px rgba(61,255,160,.4)", display: "flex", alignItems: "center", justifyContent: "center", gap: 22, fontSize: 60, letterSpacing: 1 }}>
            <svg width="58" height="58" viewBox="0 0 24 24" fill="none" stroke={GREEN} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12.5l5 5L20 6.5" /></svg>
            <span>SE ACEPTAN</span>
            <span style={{ color: GREEN }}>PROXIES</span>
          </div>
        )}

        {/* Premios */}
        {prizes.length > 0 && (
          <div
            style={{
              position: "absolute", top: 1510, left: 60, width: 960, height: 370, borderRadius: 34, display: "flex", flexDirection: "column", padding: "26px 44px",
              backgroundImage: "linear-gradient(160deg, rgba(120,0,110,.55), rgba(30,0,40,.9))", border: `4px solid ${PINK}`, boxShadow: "0 0 60px rgba(255,60,220,.45)",
            }}
          >
            <div style={{ display: "flex", fontSize: 112, lineHeight: 1, transform: "skewX(-8deg)", textShadow: "0 0 25px rgba(255,63,216,.9), 6px 6px 0 #5a0050" }}>INCLUYE</div>
            {o.premio1 && (
              <div style={{ display: "flex", alignItems: "center", marginTop: 34, fontSize: fit(o.premio1, 68, 1500), lineHeight: 1 }}>
                {o.premio1}
                {o.premio2 && <span style={{ color: PINK, fontSize: 80, marginLeft: 18, textShadow: `0 0 18px ${PINK}` }}>+</span>}
              </div>
            )}
            {o.premio2 && (
              <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 22, fontSize: fit(o.premio2, 66, 1400), lineHeight: 1, color: YEL, textShadow: "0 0 25px rgba(255,212,0,.6), 5px 5px 0 #3a0030" }}>
                <svg width="60" height="60" viewBox="0 0 24 24" fill={YEL}><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3V3zm-1 4v1a2 2 0 0 0 2 2V7H6zm12 0h-2v3a2 2 0 0 0 2-2V7z" /></svg>
                {o.premio2}
              </div>
            )}
            {/* Copa decorativa a la derecha */}
            <svg style={{ position: "absolute", right: 50, top: 70, transform: "rotate(8deg)" }} width="230" height="230" viewBox="0 0 24 24" fill="rgba(255,63,216,.35)"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3V3zm-1 4v1a2 2 0 0 0 2 2V7H6zm12 0h-2v3a2 2 0 0 0 2-2V7z" /></svg>
          </div>
        )}
      </div>
    ),
    {
      width: 1080,
      height: 1920,
      fonts: [
        { name: "Anton", data: anton, weight: 400, style: "normal" },
        { name: "Bebas", data: bebas, weight: 400, style: "normal" },
      ],
      headers: {
        "Cache-Control": "private, no-store",
        ...(download ? { "Content-Disposition": `attachment; filename="flyer-fecha-${event.number}.png"` } : {}),
      },
    },
  );
}
