import type { LeagueKind } from "./types";
import { archetypeKey, emptyRecord, outcomeFor, winRate, type PlayedMatch, type Record3 } from "./stats";

type Outcome = "w" | "l" | "t";

/** Fecha jugada por el jugador, como la ve el perfil. */
export interface PlayerEvent {
  eventId: string;
  startsAt: string; // ISO
  rank: number | null;
  finished: boolean;
  leagueId: string;
  leagueName: string;
  leagueKind: LeagueKind;
}

export interface PlayerDeck {
  eventId: string;
  archetype: string;
}

export interface Streak {
  kind: Outcome;
  length: number;
}

export interface DeckUsage extends Record3 {
  name: string;
  events: number;
  winRate: number;
  bestRank: number | null;
  top8: number;
  lastUsed: string; // ISO de la última fecha con ese mazo
}

export interface LeagueRecord extends Record3 {
  leagueId: string;
  name: string;
  kind: LeagueKind;
  events: number;
  top8: number;
  wins1st: number;
  bestRank: number | null;
  winRate: number;
}

export interface PlayerStats {
  /** Últimas partidas jugadas (sin byes), de la más vieja a la más nueva. */
  form: Outcome[];
  /** Racha actual: resultados iguales seguidos al final del historial. */
  current: Streak | null;
  bestWinStreak: number;
  bestUnbeaten: number;
  /** Fechas terminadas seguidas dentro del top 8. */
  bestTop8Run: number;
  currentTop8Run: number;
  decks: DeckUsage[];
  leagues: LeagueRecord[];
}

function add(r: Record3, o: Outcome) {
  if (o === "w") r.wins++;
  else if (o === "l") r.losses++;
  else r.ties++;
}

const minRank = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));

/**
 * Estadísticas del perfil: forma reciente, rachas, mazos usados y récord por liga.
 * Las rachas de partidas no cuentan los byes (no son partidas jugadas),
 * pero el récord por mazo y por liga sí, igual que el récord total del perfil.
 */
export function playerStats(
  playerId: string,
  matches: PlayedMatch[],
  events: PlayerEvent[],
  decks: PlayerDeck[],
  formSize = 10,
): PlayerStats {
  const evById = new Map(events.map((e) => [e.eventId, e]));
  const when = (eventId: string) => evById.get(eventId)?.startsAt ?? "";

  // Partidas propias con resultado, en orden cronológico.
  const played = matches
    .filter((m) => m.p1 === playerId || m.p2 === playerId)
    .map((m) => ({ m, o: outcomeFor(m, playerId) }))
    .filter((x): x is { m: PlayedMatch; o: Outcome } => x.o !== null)
    .sort((a, b) => when(a.m.eventId).localeCompare(when(b.m.eventId)) || a.m.eventId.localeCompare(b.m.eventId) || a.m.round - b.m.round);

  const games = played.filter((x) => x.m.p2 !== null).map((x) => x.o);
  let bestWinStreak = 0;
  let bestUnbeaten = 0;
  let win = 0;
  let unbeaten = 0;
  for (const o of games) {
    win = o === "w" ? win + 1 : 0;
    unbeaten = o === "l" ? 0 : unbeaten + 1;
    bestWinStreak = Math.max(bestWinStreak, win);
    bestUnbeaten = Math.max(bestUnbeaten, unbeaten);
  }
  let current: Streak | null = null;
  if (games.length) {
    const kind = games[games.length - 1];
    let length = 0;
    for (let i = games.length - 1; i >= 0 && games[i] === kind; i--) length++;
    current = { kind, length };
  }

  // Top 8 seguidos, solo fechas terminadas.
  const finished = events.filter((e) => e.finished).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  let bestTop8Run = 0;
  let run = 0;
  for (const e of finished) {
    run = e.rank !== null && e.rank <= 8 ? run + 1 : 0;
    bestTop8Run = Math.max(bestTop8Run, run);
  }
  const currentTop8Run = run;

  // Récord de cada fecha, para repartir entre mazos y ligas.
  const perEvent = new Map<string, Record3>();
  for (const { m, o } of played) {
    const r = perEvent.get(m.eventId) ?? emptyRecord();
    add(r, o);
    perEvent.set(m.eventId, r);
  }
  const merge = (into: Record3, eventId: string) => {
    const r = perEvent.get(eventId);
    if (!r) return;
    into.wins += r.wins;
    into.losses += r.losses;
    into.ties += r.ties;
  };

  const deckGroups = new Map<string, DeckUsage & { names: Map<string, number> }>();
  for (const d of decks) {
    if (!d.archetype?.trim()) continue;
    const k = archetypeKey(d.archetype);
    const ev = evById.get(d.eventId);
    const g =
      deckGroups.get(k) ??
      { name: "", names: new Map(), events: 0, winRate: 0, bestRank: null, top8: 0, lastUsed: "", ...emptyRecord() };
    const label = d.archetype.trim();
    g.names.set(label, (g.names.get(label) ?? 0) + 1);
    g.events++;
    merge(g, d.eventId);
    if (ev) {
      g.bestRank = minRank(g.bestRank, ev.rank);
      if (ev.rank !== null && ev.rank <= 8) g.top8++;
      if (ev.startsAt > g.lastUsed) g.lastUsed = ev.startsAt;
    }
    deckGroups.set(k, g);
  }
  const deckList = [...deckGroups.values()]
    .map(({ names, ...g }) => ({
      ...g,
      name: [...names.entries()].sort((a, b) => b[1] - a[1])[0][0],
      winRate: winRate(g),
    }))
    .sort((a, b) => b.events - a.events || b.lastUsed.localeCompare(a.lastUsed));

  const leagueGroups = new Map<string, LeagueRecord>();
  for (const e of events) {
    const g =
      leagueGroups.get(e.leagueId) ??
      { leagueId: e.leagueId, name: e.leagueName, kind: e.leagueKind, events: 0, top8: 0, wins1st: 0, bestRank: null, winRate: 0, ...emptyRecord() };
    g.events++;
    merge(g, e.eventId);
    g.bestRank = minRank(g.bestRank, e.rank);
    if (e.rank !== null && e.rank <= 8) g.top8++;
    if (e.rank === 1) g.wins1st++;
    leagueGroups.set(e.leagueId, g);
  }
  const leagueList = [...leagueGroups.values()]
    .map((g) => ({ ...g, winRate: winRate(g) }))
    .sort((a, b) => b.events - a.events || a.name.localeCompare(b.name));

  return {
    form: games.slice(-formSize),
    current,
    bestWinStreak,
    bestUnbeaten,
    bestTop8Run,
    currentTop8Run,
    decks: deckList,
    leagues: leagueList,
  };
}
