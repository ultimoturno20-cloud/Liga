// Motor de rondas suizas y desempates (estilo Play! Pokémon).
// Funciones puras: no tocan la base de datos, así se pueden testear.

export type Result = "p1" | "p2" | "tie";

export interface MatchLike {
  round: number;
  table: number | null;
  p1: string;
  p2: string | null; // null = bye
  result: Result | null; // null = sin confirmar
}

export interface PlayerLike {
  id: string;
  name: string;
  dropped?: boolean;
}

export interface Record {
  id: string;
  name: string;
  wins: number;
  losses: number;
  ties: number;
  points: number;
  opponents: string[];
  omw: number;
  oomw: number;
  dropped: boolean;
}

/** Rondas sugeridas según cantidad de jugadores (tabla usada por TOM para TCG). */
export function suggestedRounds(players: number): number {
  if (players <= 8) return 3;
  if (players <= 12) return 4;
  if (players <= 32) return 5;
  if (players <= 64) return 6;
  if (players <= 128) return 7;
  if (players <= 226) return 8;
  return 9;
}

const MIN_WIN_RATE = 0.25;

function baseRecords(players: PlayerLike[], matches: MatchLike[]) {
  const recs = new Map<string, Record>();
  for (const p of players) {
    recs.set(p.id, {
      id: p.id,
      name: p.name,
      wins: 0,
      losses: 0,
      ties: 0,
      points: 0,
      opponents: [],
      omw: 0,
      oomw: 0,
      dropped: !!p.dropped,
    });
  }
  for (const m of matches) {
    const a = recs.get(m.p1);
    if (!a) continue;
    if (m.p2 === null) {
      // El bye cuenta como victoria, pero no como rival para los desempates.
      a.wins++;
      continue;
    }
    const b = recs.get(m.p2);
    if (!b) continue;
    a.opponents.push(b.id);
    b.opponents.push(a.id);
    if (m.result === "p1") {
      a.wins++;
      b.losses++;
    } else if (m.result === "p2") {
      b.wins++;
      a.losses++;
    } else if (m.result === "tie") {
      a.ties++;
      b.ties++;
    }
  }
  for (const r of recs.values()) r.points = r.wins * 3 + r.ties;
  return recs;
}

function winRate(r: Record): number {
  const games = r.wins + r.losses + r.ties;
  if (!games) return MIN_WIN_RATE;
  return Math.max(MIN_WIN_RATE, (r.wins + r.ties * 0.5) / games);
}

/** Tabla de una fecha: puntos, luego OMW% y OOMW%. */
export function standings(players: PlayerLike[], matches: MatchLike[]): Record[] {
  const recs = baseRecords(players, matches);
  const avg = (ids: string[], f: (id: string) => number) =>
    ids.length ? ids.reduce((s, id) => s + f(id), 0) / ids.length : 0;
  for (const r of recs.values()) {
    r.omw = avg(r.opponents, (id) => winRate(recs.get(id)!));
  }
  for (const r of recs.values()) {
    r.oomw = avg(r.opponents, (id) => recs.get(id)!.omw);
  }
  return [...recs.values()].sort(
    (a, b) =>
      b.points - a.points ||
      b.omw - a.omw ||
      b.oomw - a.oomw ||
      a.name.localeCompare(b.name, "es"),
  );
}

export interface Pairing {
  table: number | null;
  p1: string;
  p2: string | null;
}

/**
 * Empareja la próxima ronda: por puntos, sin repetir rivales si se puede,
 * y con bye para el jugador de menos puntos que todavía no tuvo uno.
 * `random` permite tests deterministas.
 */
export function pairNextRound(
  players: PlayerLike[],
  matches: MatchLike[],
  random: () => number = Math.random,
): Pairing[] {
  const table = standings(players, matches).filter((r) => !r.dropped);
  // Mezcla dentro de cada grupo de puntos para no repetir siempre el mismo orden.
  const groups = new Map<number, Record[]>();
  for (const r of table) groups.set(r.points, [...(groups.get(r.points) ?? []), r]);
  const ordered = [...groups.keys()]
    .sort((a, b) => b - a)
    .flatMap((k) => shuffle(groups.get(k)!, random))
    .map((r) => r.id);

  const played = new Set<string>();
  const hadBye = new Set<string>();
  for (const m of matches) {
    if (m.p2 === null) hadBye.add(m.p1);
    else {
      played.add(`${m.p1}|${m.p2}`);
      played.add(`${m.p2}|${m.p1}`);
    }
  }

  let bye: string | null = null;
  if (ordered.length % 2 === 1) {
    for (let i = ordered.length - 1; i >= 0; i--) {
      if (!hadBye.has(ordered[i])) {
        bye = ordered.splice(i, 1)[0];
        break;
      }
    }
    if (bye === null) bye = ordered.pop()!;
  }

  const pairs = backtrack(ordered, played) ?? greedy(ordered, played);
  const out: Pairing[] = pairs.map(([p1, p2], i) => ({ table: i + 1, p1, p2 }));
  if (bye !== null) out.push({ table: null, p1: bye, p2: null });
  return out;
}

function shuffle<T>(arr: T[], random: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Busca emparejar sin revanchas, priorizando rivales cercanos en la tabla.
function backtrack(
  ids: string[],
  played: Set<string>,
  budget = { steps: 20000 },
): [string, string][] | null {
  if (ids.length === 0) return [];
  if (--budget.steps < 0) return null;
  const [a, ...rest] = ids;
  for (let j = 0; j < rest.length; j++) {
    const b = rest[j];
    if (played.has(`${a}|${b}`)) continue;
    const remaining = rest.filter((_, k) => k !== j);
    const sub = backtrack(remaining, played, budget);
    if (sub) return [[a, b], ...sub];
  }
  return null;
}

function greedy(ids: string[], played: Set<string>): [string, string][] {
  const pool = [...ids];
  const out: [string, string][] = [];
  while (pool.length > 1) {
    const a = pool.shift()!;
    let j = pool.findIndex((b) => !played.has(`${a}|${b}`));
    if (j < 0) j = 0;
    out.push([a, pool.splice(j, 1)[0]]);
  }
  return out;
}

/** Puntos de temporada: suma la tabla de puntos según el puesto final de cada fecha. */
/**
 * Tabla de la temporada: puntos por puesto (estilo F1) más puntos por asistencia a cada fecha.
 * Desempate: más fechas ganadas, después mejor puesto en la fecha más reciente que jugó alguno de los dos.
 * `eventOrder` lista las fechas terminadas de la más vieja a la más nueva.
 */
export function seasonTable(
  placements: { playerId: string; name: string; eventId: string; rank: number }[],
  pointsByRank: number[],
  attendance = 0,
  eventOrder: string[] = [],
) {
  type Row = { playerId: string; name: string; points: number; events: number; wins: number; best: number; ranks: Map<string, number> };
  const acc = new Map<string, Row>();
  for (const p of placements) {
    const cur = acc.get(p.playerId) ?? { playerId: p.playerId, name: p.name, points: 0, events: 0, wins: 0, best: Infinity, ranks: new Map() };
    cur.points += (pointsByRank[p.rank - 1] ?? 0) + attendance;
    cur.events += 1;
    if (p.rank === 1) cur.wins += 1;
    cur.best = Math.min(cur.best, p.rank);
    cur.ranks.set(p.eventId, p.rank);
    acc.set(p.playerId, cur);
  }
  const latest = [...eventOrder].reverse();
  const byLatest = (a: Row, b: Row) => {
    for (const e of latest) {
      const ra = a.ranks.get(e) ?? Infinity;
      const rb = b.ranks.get(e) ?? Infinity;
      if (ra !== rb) return ra - rb;
    }
    return 0;
  };
  return [...acc.values()]
    .sort((a, b) => b.points - a.points || b.wins - a.wins || byLatest(a, b) || a.best - b.best || a.name.localeCompare(b.name, "es"))
    .map((r) => ({ playerId: r.playerId, name: r.name, points: r.points, events: r.events, wins: r.wins, best: r.best }));
}
