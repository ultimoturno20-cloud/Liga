// Revisión previa al cierre de una fecha: qué falta, qué conviene mirar y el top 8 que va a quedar.
// Funciones puras: no tocan la base de datos, así se pueden testear.
import type { MatchLike, Record } from "./swiss";
import type { TomStanding } from "./tom";

export const REVIEW_TOP = 8;
/** Una fecha con rondas que empezó hace más de esto ya se jugó, aunque falte alguna ronda. */
const PLAYED_AFTER_MS = 8 * 3600e3;

export interface ReviewCheck {
  /** block: no se puede cerrar. warn: conviene mirarlo. ok: verificado. */
  level: "block" | "warn" | "ok";
  text: string;
}
export interface ReviewPlace {
  id: string;
  name: string;
  place: number;
  points: number;
  record: string;
  credits: number;
  /** Empata en puntos con el puesto de arriba o el de abajo. */
  tiebreak: boolean;
}
export interface CloseReview {
  top: ReviewPlace[];
  checks: ReviewCheck[];
  blocked: boolean;
  /** Orden completo que se revisó: si cambia antes de cerrar, hay que revisar de nuevo. */
  order: string[];
  /** Créditos por puesto que se revisaron. */
  prizes: number[];
}

export interface TomFile {
  receivedAt: string;
  standings: TomStanding[];
}

/** La fecha tiene rondas y ya se jugó (terminaron todas, o empezó hace muchas horas), pero sigue abierta. */
export function playedButOpen(
  e: { status: string; startsAt: string; totalRounds: number | null; rounds: number; pending: number },
  now: number = Date.now(),
): boolean {
  if (e.status === "finished" || !e.rounds) return false;
  const complete = !!e.totalRounds && e.rounds >= e.totalRounds && e.pending === 0;
  return complete || now - Date.parse(e.startsAt) > PLAYED_AFTER_MS;
}

const list = (names: string[], max = 5) =>
  names.length <= max ? names.join(", ") : `${names.slice(0, max).join(", ")} y ${names.length - max} más`;
const pct = (n: number) => `${(n * 100).toLocaleString("es-AR", { maximumFractionDigits: 2 })}%`;

/**
 * Compara el orden de la web con el de TOM. TOM numera cada división por separado y aparta los drops,
 * así que se compara el orden relativo dentro de cada división.
 */
export function compareWithTom(
  table: { id: string; name: string }[],
  standings: TomStanding[],
  pokemonIds: Map<string, string>,
) {
  const tomOf = new Map(standings.map((s) => [s.pokemonId, s]));
  const seen = new Set<string>();
  const byDivision = new Map<string, { name: string; web: number; tom: TomStanding }[]>();
  table.forEach((r, i) => {
    const tom = tomOf.get(pokemonIds.get(r.id) ?? "");
    if (!tom) return;
    seen.add(tom.pokemonId);
    byDivision.set(tom.division, [...(byDivision.get(tom.division) ?? []), { name: r.name, web: i + 1, tom }]);
  });
  const differences: { name: string; web: number; tom: number; division: string }[] = [];
  for (const [division, rows] of byDivision) {
    const expected = [...rows].sort((a, b) => a.tom.place - b.tom.place);
    rows.forEach((r, i) => {
      if (expected[i] !== r) differences.push({ name: r.name, web: r.web, tom: r.tom.place, division });
    });
  }
  differences.sort((a, b) => a.web - b.web);
  return { differences, compared: seen.size, unmatched: standings.length - seen.size, divisions: byDivision.size };
}

export function reviewClose(input: {
  table: Record[];
  matches: MatchLike[];
  totalRounds: number | null;
  prizes: number[];
  topCut: number;
  /** La fecha viene de TOM. */
  fromTom: boolean;
  /** Último archivo de TOM guardado; null si no se guardó ninguno. */
  tom: TomFile | null;
  pokemonIds: Map<string, string>;
}): CloseReview {
  const { table, matches, totalRounds, prizes, fromTom, tom } = input;
  const checks: ReviewCheck[] = [];
  const add = (level: ReviewCheck["level"], text: string) => checks.push({ level, text });
  const played = Math.max(0, ...matches.map((m) => m.round));

  const pending = matches.filter((m) => m.p2 !== null && m.result === null).length;
  if (!played) add("block", "Todavía no hay rondas cargadas.");
  else if (pending) add("block", pending === 1 ? "Falta confirmar 1 resultado." : `Falta confirmar ${pending} resultados.`);
  else if (totalRounds && played < totalRounds) add("warn", `Se jugaron ${played} de ${totalRounds} rondas. Cerrá solo si no va a haber más.`);
  else add("ok", `Están los resultados de ${played === 1 ? "la única ronda" : `las ${played} rondas`}.`);

  if (fromTom) {
    if (!tom) {
      add("warn", "No hay posiciones de TOM guardadas para comparar. Finalizá el torneo en TOM y volvé a subir el archivo.");
    } else if (!tom.standings.length) {
      add("warn", "El torneo no está finalizado en TOM: faltan las posiciones finales y puede faltar algún drop. Finalizalo, esperá que se suba y revisá de nuevo.");
    } else {
      const c = compareWithTom(table, tom.standings, input.pokemonIds);
      if (c.differences.length) {
        const shown = c.differences.slice(0, 5).map((d) =>
          `${d.name} (web ${d.web}.º, TOM ${d.tom}.º${c.divisions > 1 ? ` en ${d.division}` : ""})`);
        const rest = c.differences.length - shown.length;
        add("warn", `El orden no coincide con TOM: ${shown.join(", ")}${rest > 0 ? ` y ${rest} más` : ""}. Al cerrar queda el orden de la web.`);
      } else if (c.compared) {
        add("ok", c.divisions > 1
          ? "El orden coincide con el de TOM dentro de cada división."
          : "El orden coincide con las posiciones finales de TOM.");
      }
      if (c.unmatched) {
        add("warn", `${c.unmatched === 1 ? "1 jugador" : `${c.unmatched} jugadores`} de las posiciones de TOM no ${c.unmatched === 1 ? "aparece" : "aparecen"} en la fecha por Player ID.`);
      }
    }
  }

  if (input.topCut) add("warn", `La liga tiene top cut de ${input.topCut}, pero los puestos salen de la tabla de puntos, no de la eliminación directa.`);

  if (played) {
    const inRound = (id: string, n?: number) => matches.some((m) => (n === undefined || m.round === n) && (m.p1 === id || m.p2 === id));
    const never = table.filter((r) => !inRound(r.id));
    const left = table.filter((r) => !r.dropped && inRound(r.id) && !inRound(r.id, played));
    if (never.length) add("warn", `Sin ninguna partida, pero van a recibir puesto y puntos por asistencia: ${list(never.map((r) => r.name))}.`);
    if (left.length) add("warn", `No jugaron la última ronda y no figuran con drop: ${list(left.map((r) => r.name))}.`);
  }

  const a = table[REVIEW_TOP - 1];
  const b = table[REVIEW_TOP];
  if (a && b && a.points === b.points) {
    const how =
      a.omw !== b.omw
        ? `por el % de victorias de los rivales (${pct(a.omw)} contra ${pct(b.omw)})`
        : a.oomw !== b.oomw
          ? `por el % de los rivales de sus rivales (${pct(a.oomw)} contra ${pct(b.oomw)})`
          : "solo por orden alfabético, porque empatan en todo";
    add("warn", `${a.name} (${REVIEW_TOP}.º) y ${b.name} (${REVIEW_TOP + 1}.º) tienen ${a.points} puntos: el corte del top ${REVIEW_TOP} se define ${how}.`);
  }

  if (!prizes.some((n) => n > 0)) add("warn", "No hay créditos por puesto cargados: si cerrás así, no se acredita nada.");

  return {
    top: table.slice(0, REVIEW_TOP).map((r, i) => ({
      id: r.id,
      name: r.name,
      place: i + 1,
      points: r.points,
      record: `${r.wins}-${r.losses}-${r.ties}`,
      credits: Math.max(0, prizes[i] ?? 0),
      tiebreak: table[i - 1]?.points === r.points || table[i + 1]?.points === r.points,
    })),
    checks,
    blocked: checks.some((c) => c.level === "block"),
    order: table.map((r) => r.id),
    prizes,
  };
}
