import { describe, expect, it } from "vitest";
import { oneEdit, pairKey, suggestDuplicates, type Activity } from "./duplicates";
import type { StaffUser } from "./users";

const user = (o: Partial<StaffUser>): StaffUser => ({
  player_id: "p", profile_id: null, display_name: "X", email: null, role: null,
  registered_at: "2026-12-01T00:00:00Z", last_sign_in_at: null, birth_date: null, pokemon_id: null,
  tcg_live_user: null, founder: false, balance: 0, events_played: 0, last_event_at: null, ...o,
});
const acc = (id: string, name: string, o: Partial<StaffUser> = {}) =>
  user({ player_id: id, profile_id: `u-${id}`, role: "player", display_name: name, ...o });
const tom = (id: string, name: string, pid = `90000${id.length}${id.charCodeAt(0)}`) => user({ player_id: id, display_name: name, pokemon_id: pid });
const act = (player_id: string, played: boolean, event_id = "e1"): Activity => ({ player_id, event_id, event: "Fecha 1 (18 dic)", played });
const pairs = (users: StaffUser[], activity?: Activity[], hidden?: Set<string>) =>
  suggestDuplicates(users, activity, hidden).map((s) => [s.account.player_id, s.unlinked.player_id, s.likely]);

describe("suggestDuplicates", () => {
  it("encuentra el mismo nombre sin importar mayúsculas, tildes ni orden", () => {
    expect(pairs([acc("a", "Lucas Guerrero"), tom("t", "lucas guerrero"), tom("z", "lucas lozada")])).toEqual([["a", "t", true]]);
    expect(pairs([acc("a", "Pérez, Tomás"), tom("t", "tomas perez")])).toEqual([["a", "t", true]]);
  });
  it("un nombre de pila corto sugiere a todos los posibles, sin darlos por seguros", () => {
    const r = suggestDuplicates([acc("a", "nico"), tom("t", "nicolas ayala"), tom("w", "nicolas frutos"), tom("z", "franco tercero")]);
    expect(r.map((s) => [s.unlinked.player_id, s.likely])).toEqual([["t", false], ["w", false]]);
    expect(r[0].warnings[0]).toContain("Solo coincide el nombre de pila");
  });
  it("nombre de pila más apellido en el email es muy probable", () => {
    const r = suggestDuplicates([acc("a", "fede", { email: "molmos@x.com" }), tom("t", "federico olmos"), tom("w", "federico luna")]);
    expect(r.map((s) => [s.unlinked.player_id, s.likely, s.warnings.length])).toEqual([["t", true, 0]]);
  });
  it("el email ayuda a decidir entre dos con el mismo nombre de pila", () => {
    const r = suggestDuplicates([acc("a", "nico", { email: "nicolas.ayala@x.com" }), tom("t", "nicolas ayala"), tom("w", "nicolas frutos")]);
    expect(r.map((s) => [s.unlinked.player_id, s.likely])).toEqual([["t", true]]);
  });
  it("acepta nombres más completos, abreviados, apodos y una letra cambiada", () => {
    for (const [a, t] of [["Leonardo Soria", "leonardo el choque soria"], ["Lucia M.", "lucia martinez"], ["Fran Tercero", "franco tercero"], ["Martina Salisson", "martina salison"]])
      expect(pairs([acc("a", a), tom("t", t)])).toHaveLength(1);
  });
  it("Player ID igual o con un dígito cambiado", () => {
    expect(pairs([acc("a", "Tino", { pokemon_id: "0123456" }), tom("t", "valentin gomez", "123456")])).toEqual([["a", "t", true]]);
    const r = suggestDuplicates([acc("a", "Tino", { pokemon_id: "5123465" }), tom("t", "valentin gomez", "5123456")]);
    expect(r[0]).toMatchObject({ likely: false });
    expect(r[0].reasons[0]).toContain("casi iguales");
  });
  it("con Player ID bien distintos solo sugiere si coincide el nombre completo, y avisa", () => {
    expect(pairs([acc("a", "Nico.Greninja", { pokemon_id: "1111111" }), tom("t", "nicolas ayala", "5555555")])).toEqual([]);
    const r = suggestDuplicates([acc("a", "Ana Paz", { pokemon_id: "1111111" }), tom("t", "ana paz", "5555555")]);
    expect(r[0].likely).toBe(false);
    expect(r[0].warnings).toHaveLength(1);
  });
  it("si los dos jugaron la misma fecha, son dos personas", () => {
    const users = [acc("a", "Lucas Guerrero"), tom("t", "lucas guerrero")];
    expect(pairs(users, [act("a", true), act("t", true)])).toEqual([]);
    expect(pairs(users, [act("a", true, "e2"), act("t", true)])).toHaveLength(1);
    const r = suggestDuplicates(users, [act("a", false), act("t", true)]);
    expect(r[0].reasons.at(-1)).toContain("se anotó a la Fecha 1 (18 dic)");
  });
  it("no compara cuentas entre sí ni jugadores de TOM entre sí", () => {
    expect(pairs([acc("a", "Lautaro"), acc("b", "Lautaro"), tom("t", "ana paz"), tom("w", "ana paz")])).toEqual([]);
  });
  it("a la cuenta del organizador no la sugiere solo por el nombre de pila", () => {
    expect(pairs([acc("a", "Seb", { role: "admin" }), tom("t", "sebastian velazco")])).toEqual([]);
  });
  it("lo descartado no vuelve, y deja lugar a la siguiente posibilidad", () => {
    const users = [acc("a", "Lucas Guerrero"), tom("t", "lucas guerrero"), tom("w", "lucas guerrera")];
    expect(pairs(users, [], new Set([pairKey("a", "t")]))).toEqual([["a", "w", true]]);
  });
});

describe("oneEdit", () => {
  it("detecta un cambio, no dos", () => {
    expect(oneEdit("12345", "12354")).toBe(true);
    expect(oneEdit("12345", "1245")).toBe(true);
    expect(oneEdit("12345", "12395")).toBe(true);
    expect(oneEdit("12345", "12345")).toBe(false);
    expect(oneEdit("12345", "13254")).toBe(false);
  });
});
