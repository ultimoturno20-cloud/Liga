import type { Result } from "./swiss";

/** Partida confirmada, vista desde la base. player2 null = bye. */
export interface PlayedMatch {
  eventId: string;
  round: number;
  p1: string;
  p2: string | null;
  result: Result | null;
}

export interface Record3 {
  wins: number;
  losses: number;
  ties: number;
}

export const emptyRecord = (): Record3 => ({ wins: 0, losses: 0, ties: 0 });

export function winRate(r: Record3) {
  const n = r.wins + r.losses + r.ties;
  return n ? r.wins / n : 0;
}

/** Resultado de una partida para un jugador. Los byes cuentan como victoria. */
export function outcomeFor(m: PlayedMatch, playerId: string): "w" | "l" | "t" | null {
  if (m.p2 === null) return m.p1 === playerId ? "w" : null;
  if (!m.result) return null;
  if (m.result === "tie") return "t";
  const won = (m.result === "p1" && m.p1 === playerId) || (m.result === "p2" && m.p2 === playerId);
  return won ? "w" : "l";
}

function add(r: Record3, o: "w" | "l" | "t") {
  if (o === "w") r.wins++;
  else if (o === "l") r.losses++;
  else r.ties++;
}

/** Récord total y contra cada rival (sin contar byes en los rivales). */
export function playerRecord(matches: PlayedMatch[], playerId: string) {
  const total = emptyRecord();
  const vs = new Map<string, Record3>();
  let byes = 0;
  for (const m of matches) {
    if (m.p1 !== playerId && m.p2 !== playerId) continue;
    const o = outcomeFor(m, playerId);
    if (!o) continue;
    add(total, o);
    if (m.p2 === null) {
      byes++;
      continue;
    }
    const opp = m.p1 === playerId ? m.p2 : m.p1;
    const r = vs.get(opp) ?? emptyRecord();
    add(r, o);
    vs.set(opp, r);
  }
  const opponents = [...vs.entries()]
    .map(([id, r]) => ({ id, ...r, games: r.wins + r.losses + r.ties }))
    .sort((a, b) => b.games - a.games || b.wins - a.wins);
  return { total, byes, opponents };
}

export interface DeckEntry {
  eventId: string;
  playerId: string;
  archetype: string;
  rank: number | null;
}

/** Normaliza el nombre del arquetipo para agrupar ("charizard ex" = "Charizard EX "). */
export function archetypeKey(name: string) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export interface ArchetypeStat extends Record3 {
  name: string;
  decks: number;
  share: number;
  top8: number;
  wins1st: number;
  winRate: number;
}

/**
 * Estadísticas por arquetipo: cuántas veces se jugó, porcentaje del total,
 * entradas al top 8, fechas ganadas y récord en partidas (sin byes).
 */
export function archetypeStats(decks: DeckEntry[], matches: PlayedMatch[]): ArchetypeStat[] {
  const deckOf = new Map(decks.map((d) => [`${d.eventId}:${d.playerId}`, archetypeKey(d.archetype)]));
  const groups = new Map<string, ArchetypeStat & { names: Map<string, number> }>();
  for (const d of decks) {
    const k = archetypeKey(d.archetype);
    const g =
      groups.get(k) ??
      { name: "", names: new Map(), decks: 0, share: 0, top8: 0, wins1st: 0, winRate: 0, ...emptyRecord() };
    g.names.set(d.archetype.trim(), (g.names.get(d.archetype.trim()) ?? 0) + 1);
    g.decks++;
    if (d.rank !== null && d.rank <= 8) g.top8++;
    if (d.rank === 1) g.wins1st++;
    groups.set(k, g);
  }
  for (const m of matches) {
    if (m.p2 === null || !m.result) continue;
    for (const pid of [m.p1, m.p2]) {
      const k = deckOf.get(`${m.eventId}:${pid}`);
      const g = k ? groups.get(k) : undefined;
      const o = outcomeFor(m, pid);
      if (g && o) add(g, o);
    }
  }
  const total = decks.length || 1;
  return [...groups.values()]
    .map(({ names, ...g }) => ({
      ...g,
      // El nombre más usado para mostrar.
      name: [...names.entries()].sort((a, b) => b[1] - a[1])[0][0],
      share: g.decks / total,
      winRate: winRate(g),
    }))
    .sort((a, b) => b.decks - a.decks || b.top8 - a.top8 || a.name.localeCompare(b.name));
}

export interface Attendance {
  eventId: string;
  playerId: string;
  startsAt: string; // ISO
}

export interface CreditMove {
  amount: number;
  createdAt: string; // ISO
}

export interface MonthReport {
  month: string; // YYYY-MM en hora argentina
  events: number;
  attendance: number;
  unique: number;
  newPlayers: number;
  creditsGiven: number;
  creditsRedeemed: number;
}

/** Mes en hora de Buenos Aires (UTC-3, sin horario de verano). */
export function monthAR(iso: string) {
  const d = new Date(new Date(iso).getTime() - 3 * 3600_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Reporte mensual: asistencia, jugadores únicos y nuevos, créditos entregados y canjeados. */
export function monthlyReport(att: Attendance[], credits: CreditMove[]): MonthReport[] {
  const firstSeen = new Map<string, string>();
  for (const a of [...att].sort((x, y) => x.startsAt.localeCompare(y.startsAt))) {
    if (!firstSeen.has(a.playerId)) firstSeen.set(a.playerId, a.eventId);
  }
  const months = new Map<string, MonthReport & { ev: Set<string>; pl: Set<string>; nw: Set<string> }>();
  const get = (m: string) => {
    let r = months.get(m);
    if (!r) {
      r = { month: m, events: 0, attendance: 0, unique: 0, newPlayers: 0, creditsGiven: 0, creditsRedeemed: 0, ev: new Set(), pl: new Set(), nw: new Set() };
      months.set(m, r);
    }
    return r;
  };
  for (const a of att) {
    const r = get(monthAR(a.startsAt));
    r.ev.add(a.eventId);
    r.pl.add(a.playerId);
    r.attendance++;
    if (firstSeen.get(a.playerId) === a.eventId) r.nw.add(a.playerId);
  }
  for (const c of credits) {
    const r = get(monthAR(c.createdAt));
    if (c.amount > 0) r.creditsGiven += c.amount;
    else r.creditsRedeemed += -c.amount;
  }
  return [...months.values()]
    .map(({ ev, pl, nw, ...r }) => ({ ...r, events: ev.size, unique: pl.size, newPlayers: nw.size }))
    .sort((a, b) => b.month.localeCompare(a.month));
}
