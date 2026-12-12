import { outcomeFor, type PlayedMatch } from "./stats";

export interface BadgeInput {
  events: { eventId: string; kind: "local" | "live"; rank: number | null; finished: boolean }[];
  matches: PlayedMatch[];
  decks: { eventId: string; archetype: string }[];
  founder?: boolean;
}

export interface Badge {
  id: string;
  icon: string;
  name: string;
  detail: string;
  earned: boolean;
  progress?: string;
}

const key = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** Insignias que se calculan desde el historial. Devuelve primero las ganadas. */
export function computeBadges(playerId: string, input: BadgeInput): Badge[] {
  const played = input.events.length;
  const finished = input.events.filter((e) => e.finished && e.rank !== null);
  const wins = finished.filter((e) => e.rank === 1).length;
  const top8 = finished.filter((e) => e.rank! <= 8).length;
  const podiums = finished.filter((e) => e.rank! <= 3).length;
  const kinds = new Set(input.events.map((e) => e.kind));

  // Invicto: terminó una fecha sin perder ninguna partida.
  const unbeaten = finished.some((e) => {
    const ms = input.matches.filter((m) => m.eventId === e.eventId);
    return ms.length > 0 && ms.every((m) => outcomeFor(m, playerId) !== "l");
  });

  // Racha de victorias seguidas (en orden de fecha y ronda).
  const order = new Map(input.events.map((e, i) => [e.eventId, i]));
  const seq = input.matches
    .filter((m) => m.p2 !== null)
    .sort((a, b) => (order.get(b.eventId) ?? 0) - (order.get(a.eventId) ?? 0) || a.round - b.round);
  let streak = 0;
  let best = 0;
  for (const m of seq) {
    const o = outcomeFor(m, playerId);
    streak = o === "w" ? streak + 1 : 0;
    best = Math.max(best, streak);
  }

  const archetypes = new Map<string, number>();
  for (const d of input.decks) archetypes.set(key(d.archetype), (archetypes.get(key(d.archetype)) ?? 0) + 1);
  const loyal = Math.max(0, ...archetypes.values());

  const step = (n: number, goal: number) => (n >= goal ? undefined : `${n} de ${goal}`);
  const list: Badge[] = [
    { id: "debut", icon: "🎴", name: "Debut", detail: "Jugó su primera fecha", earned: played >= 1 },
    { id: "habitue", icon: "📅", name: "Habitué", detail: "Jugó 10 fechas", earned: played >= 10, progress: step(played, 10) },
    { id: "veterano", icon: "🛡️", name: "Veterano", detail: "Jugó 25 fechas", earned: played >= 25, progress: step(played, 25) },
    { id: "top8", icon: "⭐", name: "Top 8", detail: "Terminó una fecha entre los 8 primeros", earned: top8 >= 1 },
    { id: "podio", icon: "🥉", name: "Podio", detail: "Terminó una fecha entre los 3 primeros", earned: podiums >= 1 },
    { id: "campeon", icon: "🏆", name: "Campeón", detail: "Ganó una fecha", earned: wins >= 1 },
    { id: "bicampeon", icon: "👑", name: "Bicampeón", detail: "Ganó 2 fechas", earned: wins >= 2, progress: wins ? step(wins, 2) : undefined },
    { id: "invicto", icon: "🔥", name: "Invicto", detail: "Terminó una fecha sin perder", earned: unbeaten },
    { id: "racha", icon: "⚡", name: "En racha", detail: "Ganó 5 partidas seguidas", earned: best >= 5, progress: step(best, 5) },
    { id: "fiel", icon: "💙", name: "Fiel a su mazo", detail: "Jugó el mismo mazo en 5 fechas", earned: loyal >= 5, progress: step(loyal, 5) },
    { id: "brewer", icon: "🧪", name: "Brewer", detail: "Jugó 4 mazos distintos", earned: archetypes.size >= 4, progress: step(archetypes.size, 4) },
    { id: "doble", icon: "🌐", name: "Doble agente", detail: "Jugó en la liga Local y en la Live", earned: kinds.size >= 2 },
  ];
  // Fundador: la da el organizador a mano y solo se muestra a quien la tiene.
  const founder: Badge[] = input.founder
    ? [{ id: "fundador", icon: "🏅", name: "Fundador", detail: "Fue parte de los comienzos de la liga Ultimo Turno", earned: true }]
    : [];
  return [...founder, ...list.filter((b) => b.earned), ...list.filter((b) => !b.earned)];
}
