"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Match, Round } from "@/lib/types";

export interface LivePlayer {
  id: string;
  display_name: string;
  tcg_live_user: string | null;
  dropped: boolean;
  checked_in: boolean;
}
export interface LiveSnapshot {
  players: LivePlayer[];
  rounds: Round[];
  matches: Match[];
}

/** Datos de una fecha que se actualizan solos con Supabase Realtime. */
export function useEventLive(eventId: string, initial: LiveSnapshot) {
  const [snap, setSnap] = useState(initial);
  const [seen, setSeen] = useState(initial);
  const [changed, setChanged] = useState<Set<string>>(new Set());
  // Si el servidor manda datos nuevos (por ejemplo, después de una acción), se toman.
  if (initial !== seen) {
    setSeen(initial);
    setSnap(initial);
  }

  useEffect(() => {
    const supabase = createClient();
    let alive = true;
    async function reload() {
      const [{ data: eps }, { data: rounds }, { data: matches }] = await Promise.all([
        supabase
          .from("event_players")
          .select("checked_in, dropped, players(id, display_name, tcg_live_user)")
          .eq("event_id", eventId),
        supabase.from("rounds").select("*").eq("event_id", eventId).order("number"),
        supabase.from("matches").select("*").eq("event_id", eventId),
      ]);
      if (!alive || !eps || !rounds || !matches) return;
      setSnap((prev) => {
        const before = new Map(prev.matches.map((m) => [m.id, JSON.stringify(m)]));
        setChanged(new Set((matches as Match[]).filter((m) => before.get(m.id) && before.get(m.id) !== JSON.stringify(m)).map((m) => m.id)));
        return {
          players: (eps as unknown as { checked_in: boolean; dropped: boolean; players: LivePlayer }[]).map((e) => ({
            ...e.players,
            dropped: e.dropped,
            checked_in: e.checked_in,
          })),
          rounds: rounds as Round[],
          matches: matches as Match[],
        };
      });
    }
    const filter = `event_id=eq.${eventId}`;
    const channel = supabase
      .channel(`event-${eventId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "matches", filter }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "rounds", filter }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "events", filter: `id=eq.${eventId}` }, reload)
      .subscribe();
    const poll = setInterval(reload, 30000); // respaldo si se corta la conexión
    return () => {
      alive = false;
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [eventId]);

  return { ...snap, changed };
}

export function matchStatus(m: Match): [string, string] {
  if (m.player2_id === null) return ["ok", "Bye"];
  if (m.confirmed) return ["ok", "Confirmado"];
  if (m.report1 && m.report2 && m.report1 !== m.report2) return ["bad", "No coinciden"];
  if (m.report1 && m.report2) return ["wait", "A confirmar"];
  if (m.report1 || m.report2) return ["wait", "Falta 1 reporte"];
  return ["", "En juego"];
}

export function useCountdown(endsAt: string | null | undefined) {
  const [now, setNow] = useState(0); // 0 hasta que corre en el navegador
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 500);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  if (!endsAt || !now) return { text: "--:--", low: false };
  const s = Math.max(0, Math.round((new Date(endsAt).getTime() - now) / 1000));
  return {
    text: `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`,
    low: s < 300,
  };
}
