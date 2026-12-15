/** Cierre de temporada: top 8 de la tabla y premios por puesto. Funciones puras. */

export const SEASON_TOP = 8;

export interface SeasonRow {
  playerId: string;
  name: string;
  points: number;
  events: number;
  wins: number;
}

export interface SeasonPlace extends SeasonRow {
  rank: number;
  prize: number;
  /** Empata en puntos con el de al lado: el puesto lo definió el desempate. */
  tiebreak: boolean;
}

/** Toma la tabla de temporada (ya ordenada con desempates) y arma el top con el premio de cada puesto. */
export function seasonPodium(table: SeasonRow[], prizes: number[], top = SEASON_TOP): SeasonPlace[] {
  const cut = table.slice(0, top);
  return cut.map((r, i) => ({
    ...r,
    rank: i + 1,
    prize: Math.max(0, prizes[i] ?? 0),
    tiebreak: table[i - 1]?.points === r.points || table[i + 1]?.points === r.points,
  }));
}

/** Motivo del movimiento de créditos que ve el jugador. */
export function seasonPrizeReason(rank: number, leagueName: string) {
  return rank === 1 ? `Campeón de la temporada, ${leagueName}` : `${rank}.º puesto de la temporada, ${leagueName}`;
}
