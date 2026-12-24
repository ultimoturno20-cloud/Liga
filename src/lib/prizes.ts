/** Créditos por puesto de una fecha: qué montos valen y cómo se propone el reparto. Funciones puras. */

/** Porcentaje del pozo para cada puesto, del 1.º al 8.º. */
export const PRIZE_SPLIT = [30, 20, 14, 12, 6, 6, 6, 6];
/** Lo que se aparta de cada entrada (por ejemplo, para el juez), en pesos. */
export const DEFAULT_DISCOUNT = 1000;

const MAX_PLACES = 64;
const MAX_PRIZE = 10_000_000;

/** Montos que se acreditan: los de la fecha o, si no tiene propios, los de la liga. Una lista vacía o en cero es "sin créditos". */
export function eventPrizes(own: number[] | null | undefined, league: number[] | null | undefined): number[] {
  return own ?? league ?? [];
}

/** Pozo a repartir: entradas menos lo que se descuenta por jugador. */
export function prizePool(players: number, fee: number, discount: number) {
  return Math.max(0, players) * Math.max(0, fee - discount);
}

/**
 * Propone el monto de cada puesto. Redondea para abajo a $100, así nunca reparte más que el pozo.
 * Los puestos de `skip` (1 = primero) ya tienen otro premio: van en cero y su parte no se redistribuye.
 */
export function suggestPrizes(pool: number, players: number, skip: number[] = []): number[] {
  return PRIZE_SPLIT.map((pct, i) => (i >= players || skip.includes(i + 1) ? 0 : Math.floor((pool * pct) / 10_000) * 100));
}

export const prizesTotal = (prizes: number[]) => prizes.reduce((a, n) => a + n, 0);

/** Valida los montos que llegan del Panel. null = volver a usar los de la liga. */
export function checkPrizes(v: number[] | null): { error: string } | null {
  if (v === null) return null;
  if (!Array.isArray(v) || v.length > MAX_PLACES) return { error: `Podés cargar hasta ${MAX_PLACES} puestos.` };
  if (v.some((n) => !Number.isInteger(n) || n < 0 || n > MAX_PRIZE)) return { error: "Cada monto tiene que ser un número de pesos sin centavos." };
  return null;
}
