import { describe, expect, it } from "vitest";
import { pairNextRound, seasonTable, standings, suggestedRounds, type MatchLike, type PlayerLike } from "./swiss";

const players = (n: number): PlayerLike[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Jugador ${i}` }));

function seeded(seed = 1) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

describe("suggestedRounds", () => {
  it("sigue la tabla de TOM", () => {
    expect(suggestedRounds(8)).toBe(3);
    expect(suggestedRounds(10)).toBe(4);
    expect(suggestedRounds(25)).toBe(5);
    expect(suggestedRounds(40)).toBe(6);
  });
});

describe("standings", () => {
  it("suma 3 por victoria, 1 por empate y cuenta el bye como victoria", () => {
    const ps = players(3);
    const ms: MatchLike[] = [
      { round: 1, table: 1, p1: "p0", p2: "p1", result: "tie" },
      { round: 1, table: null, p1: "p2", p2: null, result: null },
    ];
    const st = standings(ps, ms);
    expect(st[0].id).toBe("p2");
    expect(st[0].points).toBe(3);
    expect(st.find((r) => r.id === "p0")!.points).toBe(1);
  });

  it("desempata por OMW% con piso de 25%", () => {
    const ps = players(4);
    const ms: MatchLike[] = [
      { round: 1, table: 1, p1: "p0", p2: "p1", result: "p2" },
      { round: 1, table: 2, p1: "p2", p2: "p3", result: "p1" },
      { round: 2, table: 1, p1: "p0", p2: "p2", result: "p1" },
      { round: 2, table: 2, p1: "p1", p2: "p3", result: "p1" },
    ];
    const st = standings(ps, ms);
    // p0 y p2 quedan 1-1 (3 pts). Los rivales de p0 son p1 (2-0) y p2; los de p2 son p3 (0-2) y p0.
    const p0 = st.find((r) => r.id === "p0")!;
    const p2 = st.find((r) => r.id === "p2")!;
    expect(p0.points).toBe(p2.points);
    expect(p0.omw).toBeGreaterThan(p2.omw);
    expect(st.findIndex((r) => r.id === "p0")).toBeLessThan(st.findIndex((r) => r.id === "p2"));
    expect(st.find((r) => r.id === "p1")!.omw).toBeCloseTo((0.5 + 0.25) / 2);
  });
});

describe("pairNextRound", () => {
  it("da un solo bye con cantidad impar y nunca repite el bye", () => {
    const ps = players(7);
    const ms: MatchLike[] = [];
    const byes = new Set<string>();
    for (let r = 1; r <= 5; r++) {
      const pairs = pairNextRound(ps, ms, seeded(r));
      const bye = pairs.filter((p) => p.p2 === null);
      expect(bye).toHaveLength(1);
      expect(byes.has(bye[0].p1)).toBe(false);
      byes.add(bye[0].p1);
      for (const p of pairs) ms.push({ round: r, table: p.table, p1: p.p1, p2: p.p2, result: p.p2 ? "p1" : null });
    }
  });

  it("no repite rivales en 5 rondas con 16 jugadores", () => {
    const ps = players(16);
    const ms: MatchLike[] = [];
    const rnd = seeded(42);
    for (let r = 1; r <= 5; r++) {
      const pairs = pairNextRound(ps, ms, rnd);
      expect(pairs).toHaveLength(8);
      const seen = new Set(pairs.flatMap((p) => [p.p1, p.p2]));
      expect(seen.size).toBe(16);
      for (const p of pairs) {
        const again = ms.some((m) => (m.p1 === p.p1 && m.p2 === p.p2) || (m.p1 === p.p2 && m.p2 === p.p1));
        expect(again).toBe(false);
        ms.push({ round: r, table: p.table, p1: p.p1, p2: p.p2, result: rnd() < 0.5 ? "p1" : "p2" });
      }
    }
  });

  it("empareja por puntos y excluye a los que hicieron drop", () => {
    const ps = players(4).map((p) => (p.id === "p3" ? { ...p, dropped: true } : p));
    const ms: MatchLike[] = [
      { round: 1, table: 1, p1: "p0", p2: "p1", result: "p1" },
      { round: 1, table: 2, p1: "p2", p2: "p3", result: "p1" },
    ];
    const pairs = pairNextRound(ps, ms, seeded(3));
    expect(pairs.some((p) => p.p1 === "p3" || p.p2 === "p3")).toBe(false);
    const top = pairs.find((p) => p.p2 !== null)!;
    expect([top.p1, top.p2].sort()).toEqual(["p0", "p2"]);
  });
});

describe("seasonTable", () => {
  it("suma puntos estilo F1 por puesto", () => {
    const t = seasonTable(
      [
        { playerId: "a", name: "A", eventId: "e1", rank: 1 },
        { playerId: "b", name: "B", eventId: "e1", rank: 2 },
        { playerId: "a", name: "A", eventId: "e2", rank: 9 },
        { playerId: "b", name: "B", eventId: "e2", rank: 1 },
      ],
      [25, 18, 15, 12, 10, 8, 6, 4],
    );
    expect(t.map((r) => [r.playerId, r.points])).toEqual([
      ["b", 43],
      ["a", 25],
    ]);
  });
  it("suma asistencia y desempata por fechas ganadas y después por la última fecha", () => {
    const pts = [25, 18, 15, 12, 10, 8, 6, 4];
    // a: 1° y 9° = 25 + 2 asistencias = 27. c: 2° y 5° = 28 + 2 = 30. b: 2° = 18 + 1 = 19.
    const t = seasonTable(
      [
        { playerId: "a", name: "A", eventId: "e1", rank: 1 },
        { playerId: "c", name: "C", eventId: "e1", rank: 2 },
        { playerId: "a", name: "A", eventId: "e2", rank: 9 },
        { playerId: "c", name: "C", eventId: "e2", rank: 5 },
        { playerId: "b", name: "B", eventId: "e2", rank: 2 },
      ],
      pts,
      1,
      ["e1", "e2"],
    );
    expect(t.map((r) => [r.playerId, r.points])).toEqual([["c", 30], ["a", 27], ["b", 19]]);
    // Empate en puntos: gana quien tiene más fechas ganadas.
    const w = seasonTable(
      [
        { playerId: "x", name: "X", eventId: "e1", rank: 1 }, // 25
        { playerId: "y", name: "Y", eventId: "e1", rank: 3 }, // 15
        { playerId: "y", name: "Y", eventId: "e2", rank: 6 }, // 8 → 23 + 2 = 25
        { playerId: "x", name: "X", eventId: "e2", rank: 20 }, // 0 → 25 + 2 = 27
      ],
      pts,
      1,
      ["e1", "e2"],
    );
    expect(w[0].playerId).toBe("x");
    // Mismos puntos y sin fechas ganadas: decide el puesto en la fecha más reciente.
    const l = seasonTable(
      [
        { playerId: "p", name: "P", eventId: "e1", rank: 2 }, // 18
        { playerId: "q", name: "Q", eventId: "e1", rank: 3 }, // 15
        { playerId: "q", name: "Q", eventId: "e2", rank: 2 }, // 18 → 33
        { playerId: "p", name: "P", eventId: "e2", rank: 3 }, // 15 → 33
      ],
      pts,
      0,
      ["e1", "e2"],
    );
    expect(l.map((r) => r.playerId)).toEqual(["q", "p"]);
  });
});
