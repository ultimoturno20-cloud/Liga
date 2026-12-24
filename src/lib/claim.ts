// Reclamar un perfil: un jugador cargado desde TOM se crea la cuenta y se queda con su historial.
// El link solo lleva el id público del perfil. Lo que une la cuenta es el Player ID, que nunca se muestra.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id de jugador válido o null (viene de la URL). */
export function claimId(raw: string | string[] | undefined): string | null {
  return typeof raw === "string" && UUID.test(raw) ? raw.toLowerCase() : null;
}

/** Registro para reclamar un perfil. */
export const claimSignupPath = (playerId: string) => `/login?modo=registro&jugador=${playerId}`;

/** Perfil al que se vuelve después de crear la cuenta: ahí se avisa si quedó unido o no. */
export const claimResultPath = (playerId: string) => `/jugadores/${playerId}?reclamo=1`;

/** Destino después de entrar: solo rutas internas. */
export function safeNext(raw: string | null, fallback = "/ligas"): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\") ? raw : fallback;
}
