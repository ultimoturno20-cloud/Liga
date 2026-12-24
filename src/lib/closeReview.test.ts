import { describe, expect, it } from "vitest";
import { compareWithTom, playedButOpen, reviewClose, type TomFile } from "./closeReview";
import { standings, type MatchLike } from "./swiss";
import type { TomStanding } from "./tom";

const START = "2026-12-18T22:00:00Z";
const at = (h: number) => Date.parse(START) + h * 3600e3;

describe("playedButOpen", () => {
  const ev = { status: "running", startsAt: START, totalRounds: 5, rounds: 5, pending: 0 };
  it("avisa apenas terminan todas las rondas", () => expect(playedButOpen(ev, at(4))).toBe(true));
  it("no avisa mientras se juega", () => {
    expect(playedButOpen({ ...ev, rounds: 4 }, at(3))).toBe(false);
    expect(playedButOpen({ ...ev, pending: 2 }, at(4))).toBe(false);
  });
  it("avisa al otro día aunque falten rondas o resultados", () => {
    expect(playedButOpen({ ...ev, rounds: 4, pending: 1 }, at(12))).toBe(true);
  });
  it("no avisa si está cerrada o nunca se jugó", () => {
    expect(playedButOpen({ ...ev, status: "finished" }, at(48))).toBe(false);
    expect(playedButOpen({ ...ev, status: "scheduled", rounds: 0 }, at(48))).toBe(false);
  });
});

const masters = (...ids: string[]): TomStanding[] => ids.map((pokemonId, i) => ({ pokemonId, place: i + 1, division: "Masters" }));

describe("compareWithTom", () => {
  const table = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() }));
  const pids = new Map([["a", "1"], ["b", "2"], ["c", "3"], ["d", "4"]]);

  it("coincide", () => expect(compareWithTom(table, masters("1", "2", "3", "4"), pids).differences).toEqual([]));
  it("dice quién cambia de puesto", () => {
    expect(compareWithTom(table, masters("1", "3", "2", "4"), pids).differences).toEqual([
      { name: "B", web: 2, tom: 3, division: "Masters" },
      { name: "C", web: 3, tom: 2, division: "Masters" },
    ]);
  });
  it("compara por división y no se confunde con los drops que TOM aparta", () => {
    const tom: TomStanding[] = [...masters("1", "4"), { pokemonId: "2", place: 1, division: "Junior" }];
    const r = compareWithTom(table, tom, pids);
    expect(r).toMatchObject({ differences: [], compared: 3, unmatched: 0, divisions: 2 });
  });
  it("cuenta los que no están en la fecha", () => expect(compareWithTom(table, masters("1", "99"), pids).unmatched).toBe(1));
});

describe("reviewClose", () => {
  const players = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, name: `J${i}` }));
  // Una ronda: ganan p0..p4, todos los demás empatan en 0 puntos.
  const matches: MatchLike[] = [0, 1, 2, 3, 4].map((i) => ({ round: 1, table: i + 1, p1: `p${i}`, p2: `p${i + 5}`, result: "p1" }));
  const run = (o: Partial<Parameters<typeof reviewClose>[0]> = {}) =>
    reviewClose({
      table: standings(players, o.matches ?? matches),
      matches,
      totalRounds: 1,
      prizes: [0, 0, 300, 200],
      topCut: 0,
      fromTom: false,
      tom: null,
      pokemonIds: new Map(players.map((p) => [p.id, p.id])),
      ...o,
    });
  const warns = (r: ReturnType<typeof run>) => r.checks.filter((c) => c.level === "warn").map((c) => c.text).join("\n");

  it("arma el top 8 con sus créditos y marca los empates", () => {
    const r = run();
    expect(r.blocked).toBe(false);
    expect(r.top).toHaveLength(8);
    expect(r.order).toHaveLength(10);
    expect(r.top[2]).toMatchObject({ place: 3, name: "J2", points: 3, record: "1-0-0", credits: 300, tiebreak: true });
  });
  it("avisa si el corte del top 8 lo define el alfabeto", () => {
    expect(warns(run())).toContain("J7 (8.º) y J8 (9.º) tienen 0 puntos: el corte del top 8 se define solo por orden alfabético");
  });
  it("no deja cerrar con resultados sin confirmar o sin rondas", () => {
    expect(run({ matches: matches.map((m, i) => (i ? m : { ...m, result: null })) }).blocked).toBe(true);
    expect(run({ matches: [] }).blocked).toBe(true);
  });
  it("avisa si faltan rondas o créditos", () => {
    const w = warns(run({ totalRounds: 3, prizes: [] }));
    expect(w).toContain("Se jugaron 1 de 3 rondas");
    expect(w).toContain("No hay créditos por puesto");
  });
  it("un 0 en los primeros puestos no es un aviso", () => expect(warns(run())).not.toContain("créditos"));
  it("avisa quién dejó de jugar sin drop y quién no jugó nunca", () => {
    const two = [...matches, ...[0, 1, 2, 3].map((i): MatchLike => ({ round: 2, table: i + 1, p1: `p${i}`, p2: `p${i + 5}`, result: "p1" }))];
    const w = warns(run({ matches: two, totalRounds: 2, table: standings([...players, { id: "x", name: "Ausente" }], two) }));
    expect(w).toContain("no figuran con drop: J4, J9");
    expect(w).toContain("Sin ninguna partida, pero van a recibir puesto y puntos por asistencia: Ausente.");
  });

  const file = (standings: TomStanding[]): TomFile => ({ receivedAt: START, standings });
  it("distingue TOM sin archivo, sin finalizar, igual y distinto", () => {
    const order = run().order;
    expect(warns(run({ fromTom: true }))).toContain("No hay posiciones de TOM guardadas");
    expect(warns(run({ fromTom: true, tom: file([]) }))).toContain("no está finalizado en TOM");
    expect(run({ fromTom: true, tom: file(masters(...order)) }).checks).toContainEqual({ level: "ok", text: "El orden coincide con las posiciones finales de TOM." });
    const swapped = [order[1], order[0], ...order.slice(2)];
    expect(warns(run({ fromTom: true, tom: file(masters(...swapped)) }))).toContain("El orden no coincide con TOM: J0 (web 1.º, TOM 2.º), J1 (web 2.º, TOM 1.º).");
  });
});
