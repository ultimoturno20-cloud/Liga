/** Fila de Panel → Usuarios (función staff_users de la base). */
export interface StaffUser {
  player_id: string | null;
  profile_id: string | null;
  display_name: string;
  email: string | null;
  role: "player" | "organizer" | "admin" | null;
  registered_at: string;
  last_sign_in_at: string | null;
  birth_date: string | null;
  pokemon_id: string | null;
  tcg_live_user: string | null;
  founder: boolean;
  balance: number;
  events_played: number;
  last_event_at: string | null;
}

export const ROLE_LABEL = { player: "Jugador", organizer: "Organizador", admin: "Admin" } as const;

export type UserFilter = "todos" | "cuenta" | "sin-cuenta" | "con-saldo";
export type UserSort = "nombre" | "saldo" | "fechas" | "alta";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Busca por nombre, email, Player ID o usuario de TCG Live; filtra y ordena. */
export function filterUsers(users: StaffUser[], q: string, filter: UserFilter, sort: UserSort): StaffUser[] {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  const out = users.filter((u) => {
    if (filter === "cuenta" && !u.profile_id) return false;
    if (filter === "sin-cuenta" && u.profile_id) return false;
    if (filter === "con-saldo" && u.balance === 0) return false;
    if (!terms.length) return true;
    const hay = norm([u.display_name, u.email, u.pokemon_id, u.tcg_live_user].filter(Boolean).join(" "));
    return terms.every((t) => hay.includes(t));
  });
  const byName = (a: StaffUser, b: StaffUser) => a.display_name.localeCompare(b.display_name, "es");
  const cmp: Record<UserSort, (a: StaffUser, b: StaffUser) => number> = {
    nombre: byName,
    saldo: (a, b) => b.balance - a.balance || byName(a, b),
    fechas: (a, b) => b.events_played - a.events_played || byName(a, b),
    alta: (a, b) => b.registered_at.localeCompare(a.registered_at) || byName(a, b),
  };
  return out.sort(cmp[sort]);
}

/** Totales para el encabezado: cuentas, jugadores sin cuenta y créditos en circulación. */
export function userTotals(users: StaffUser[]) {
  return {
    accounts: users.filter((u) => u.profile_id).length,
    noAccount: users.filter((u) => !u.profile_id).length,
    credits: users.reduce((s, u) => s + u.balance, 0),
    withBalance: users.filter((u) => u.balance > 0).length,
  };
}

/** Valida el nombre para mostrar: sin espacios de más y entre 2 y 40 letras. */
export function cleanName(raw: string): { name: string } | { error: string } {
  const name = raw.replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 40) return { error: "El nombre tiene que tener entre 2 y 40 letras." };
  return { name };
}
