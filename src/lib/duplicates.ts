import { samePid } from "./signup";
import type { StaffUser } from "./users";

/** Lo que hizo un jugador en una fecha: si se anotó o hizo check-in y si tiene partidas. */
export interface Activity {
  player_id: string;
  event_id: string;
  /** Cómo se nombra la fecha en el motivo, por ejemplo «Fecha 1 (18 dic)». */
  event: string;
  played: boolean;
}

export interface DuplicateSuggestion {
  account: StaffUser & { player_id: string };
  unlinked: StaffUser & { player_id: string };
  /** true si la coincidencia es fuerte; false si es solo una posibilidad. */
  likely: boolean;
  score: number;
  reasons: string[];
  /** Datos que juegan en contra y conviene revisar antes de unir. */
  warnings: string[];
}

const LIKELY = 50;
const MIN = 20;
const PER_ACCOUNT = 3;

// Apodos que no son el comienzo del nombre (Nico, Fede o Santi ya salen por el comienzo).
const NICKNAMES: Record<string, string[]> = {
  fran: ["francisco", "franco"], lauti: ["lautaro"], lucho: ["luis", "luciano"], nacho: ["ignacio"],
  pancho: ["francisco"], pepe: ["jose"], quique: ["enrique"], tincho: ["martin"], toto: ["tomas"], beto: ["alberto", "roberto"],
};
const PARTICLES = new Set(["de", "del", "la", "las", "los", "el", "y"]);

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const words = (s: string) => plain(s).split(/[^a-z0-9]+/).filter((w) => w && !PARTICLES.has(w));
const digits = (s: string | null) => (s ?? "").replace(/\D/g, "").replace(/^0+/, "");

/** Un solo cambio: una letra de más, de menos o distinta, o dos vecinas invertidas. */
export function oneEdit(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/** «nico» es «nicolas»; las iniciales solo valen para el apellido. */
const shortFor = (short: string, full: string, first: boolean) =>
  short === full || (full.startsWith(short) && (!first || short.length >= 3)) || (first && !!NICKNAMES[short]?.includes(full));

type Clue = { score: number; reason: string; firstNameOnly?: boolean };

function nameClue(account: string, tom: string): Clue | null {
  const a = words(account);
  const t = words(tom);
  if (!a.length || !t.length) return null;
  const sa = [...a].sort().join(" ");
  const st = [...t].sort().join(" ");
  if (sa === st) return a.length > 1 ? { score: 60, reason: "Tienen el mismo nombre" } : { score: 35, reason: "Tienen el mismo nombre, sin apellido" };
  const [few, many] = a.length <= t.length ? [a, t] : [t, a];
  if (few.length > 1 && new Set(few).size > 1 && few.every((w) => many.includes(w))) return { score: 50, reason: "Uno tiene el mismo nombre que el otro, más completo" };
  if (a.length > 1 && t.length > 1 && oneEdit(sa, st)) return { score: 50, reason: "El nombre es igual salvo una letra" };
  // Nombre abreviado: la cuenta empieza igual y lo que sigue aparece en orden.
  if (!shortFor(a[0], t[0], true)) return null;
  let from = 1;
  for (const w of a.slice(1)) {
    const at = t.findIndex((x, i) => i >= from && shortFor(w, x, false));
    if (at < 0) return null;
    from = at + 1;
  }
  return a.length > 1
    ? { score: 40, reason: `«${account}» puede ser una forma corta de «${tom}»` }
    : { score: 20, reason: `«${account}» puede ser «${tom}»`, firstNameOnly: true };
}

/** Busca el nombre de TOM en el email o en el usuario de TCG Live. */
function handleClue(handle: string | null, what: string, tom: string): Clue | null {
  const [first, ...rest] = words(tom);
  const h = plain(handle ?? "").replace(/[^a-z]/g, "");
  const surname = rest.find((w) => w.length >= 4 && h.includes(w));
  if (!h || !surname) return null;
  if (first.length >= 3 && h.replace(surname, " ").includes(first)) return { score: 45, reason: `${what} tiene su nombre y apellido` };
  // Un apellido suelto puede ser de un familiar: hace falta que sea largo.
  return surname.length >= 5 ? { score: 25, reason: `${what} tiene el apellido «${surname}»` } : null;
}

/**
 * Cuentas y jugadores sin cuenta (importados de TOM) que parecen ser la misma persona, con el motivo.
 * Solo sugiere: unir lo decide siempre el organizador.
 */
export function suggestDuplicates(users: StaffUser[], activity: Activity[] = [], hidden: ReadonlySet<string> = new Set()): DuplicateSuggestion[] {
  const withPlayer = users.filter((u): u is StaffUser & { player_id: string } => !!u.player_id);
  const accounts = withPlayer.filter((u) => u.profile_id);
  const unlinked = withPlayer.filter((u) => !u.profile_id);
  const byPlayer = new Map<string, Activity[]>();
  for (const x of activity) byPlayer.set(x.player_id, [...(byPlayer.get(x.player_id) ?? []), x]);

  const groups: DuplicateSuggestion[][] = [];
  for (const account of accounts) {
    const mine: DuplicateSuggestion[] = [];
    for (const u of unlinked) {
      if (hidden.has(pairKey(account.player_id, u.player_id))) continue;
      const played = new Map((byPlayer.get(u.player_id) ?? []).filter((x) => x.played).map((x) => [x.event_id, x]));
      const own = byPlayer.get(account.player_id) ?? [];
      // Si los dos jugaron partidas en la misma fecha, son dos personas.
      if (own.some((x) => x.played && played.has(x.event_id))) continue;

      const name = nameClue(account.display_name, u.display_name);
      const pidA = digits(account.pokemon_id);
      const pidU = digits(u.pokemon_id);
      const same = samePid(pidA, pidU);
      const near = !same && pidA.length >= 5 && pidU.length >= 5 && oneEdit(pidA, pidU);
      const differ = !!pidA && !!pidU && !same && !near;
      // Con dos Player ID bien distintos, solo vale la pena mirar si el nombre completo coincide.
      if (differ && (name?.score ?? 0) < 50) continue;
      // Las cuentas del organizador no se sugieren solo por el nombre de pila.
      const staffAccount = account.role !== "player";

      const clues: Clue[] = [];
      if (same) clues.push({ score: 100, reason: "Tienen el mismo Player ID" });
      if (near) clues.push({ score: 45, reason: `Los Player ID son casi iguales (${account.pokemon_id} y ${u.pokemon_id})` });
      if (name) clues.push(name);
      const handle =
        handleClue(account.email?.split("@")[0] ?? null, "El email de la cuenta", u.display_name) ??
        handleClue(account.tcg_live_user, "El usuario de TCG Live de la cuenta", u.display_name);
      if (handle) clues.push(handle);
      let score = clues.reduce((s, c) => s + c.score, 0);
      if (score < (staffAccount ? 35 : MIN)) continue;

      const reasons = clues.map((c) => c.reason);
      const warnings: string[] = [];
      if (name?.firstNameOnly) {
        // El apellido en el email confirma un nombre de pila que ya coincidía.
        if (handle) score += 10;
        else if (clues.length === 1) warnings.push("Solo coincide el nombre de pila: preguntale antes de unir.");
      }
      const missed = own.find((x) => !x.played && played.has(x.event_id));
      if (missed) {
        score += 5;
        reasons.push(`La cuenta se anotó a la ${missed.event} pero no tiene partidas ahí, y este jugador sí`);
      }
      if (differ) {
        score -= 25;
        warnings.push("Tienen Player ID distintos. Si los unís, queda el de TOM.");
      }
      mine.push({ account, unlinked: u, score, likely: score >= LIKELY, reasons, warnings });
    }
    mine.sort((x, y) => y.score - x.score || x.unlinked.display_name.localeCompare(y.unlinked.display_name, "es"));
    // Con una coincidencia fuerte, las que solo comparten el nombre de pila sobran.
    if (mine.length) groups.push(mine.filter((s) => s.likely || !mine[0].likely).slice(0, PER_ACCOUNT));
  }
  // Las opciones de una misma cuenta quedan juntas; primero las cuentas con la coincidencia más fuerte.
  return groups
    .sort(([x], [y]) => y.score - x.score || x.account.display_name.localeCompare(y.account.display_name, "es"))
    .flat();
}

export const pairKey = (accountPlayerId: string, unlinkedId: string) => `${accountPlayerId}:${unlinkedId}`;
