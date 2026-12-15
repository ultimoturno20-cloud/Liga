import { describe, expect, it } from "vitest";
import { samePid } from "./signup";
import { filterUsers, userTotals, type StaffUser } from "./users";

const u = (o: Partial<StaffUser>): StaffUser => ({
  player_id: "p", profile_id: "a", display_name: "X", email: null, role: "player",
  registered_at: "2026-12-01T00:00:00Z", last_sign_in_at: null, birth_date: null, pokemon_id: null,
  tcg_live_user: null, founder: false, balance: 0, events_played: 0, last_event_at: null, ...o,
});

const users = [
  u({ player_id: "1", display_name: "Tomás Pérez", email: "tomas@demo.com", balance: 3000, events_played: 2 }),
  u({ player_id: "2", display_name: "Ana", email: "ana@x.com", pokemon_id: "123456", events_played: 5, registered_at: "2026-12-10T00:00:00Z" }),
  u({ player_id: "3", profile_id: null, display_name: "Bruno (TOM)", balance: 500 }),
];

describe("filterUsers", () => {
  it("busca sin importar tildes ni mayúsculas, en nombre, email y Player ID", () => {
    expect(filterUsers(users, "TOMAS", "todos", "nombre").map((x) => x.player_id)).toEqual(["1"]);
    expect(filterUsers(users, "123456", "todos", "nombre").map((x) => x.player_id)).toEqual(["2"]);
    expect(filterUsers(users, "x.com", "todos", "nombre").map((x) => x.player_id)).toEqual(["2"]);
  });
  it("filtra por cuenta y saldo", () => {
    expect(filterUsers(users, "", "sin-cuenta", "nombre").map((x) => x.player_id)).toEqual(["3"]);
    expect(filterUsers(users, "", "cuenta", "nombre").map((x) => x.player_id)).toEqual(["2", "1"]);
    expect(filterUsers(users, "", "con-saldo", "saldo").map((x) => x.player_id)).toEqual(["1", "3"]);
  });
  it("ordena por fechas jugadas y por alta", () => {
    expect(filterUsers(users, "", "todos", "fechas")[0].player_id).toBe("2");
    expect(filterUsers(users, "", "todos", "alta")[0].player_id).toBe("2");
  });
});

describe("userTotals", () => {
  it("cuenta cuentas, jugadores sin cuenta y créditos", () => {
    expect(userTotals(users)).toEqual({ accounts: 2, noAccount: 1, credits: 3500, withBalance: 2 });
  });
});

describe("samePid", () => {
  it("compara solo números y sin ceros a la izquierda", () => {
    expect(samePid("0609 3033", "6093033")).toBe(true);
    expect(samePid("6093033", "6093034")).toBe(false);
    expect(samePid("", "")).toBe(false);
    expect(samePid(null, "0")).toBe(false);
  });
});
