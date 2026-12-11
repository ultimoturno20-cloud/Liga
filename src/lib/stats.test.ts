import { describe, expect, it } from "vitest";
import { archetypeStats, monthlyReport, playerRecord, type PlayedMatch } from "./stats";

const M = (eventId: string, round: number, p1: string, p2: string | null, result: PlayedMatch["result"]): PlayedMatch => ({ eventId, round, p1, p2, result });

describe("playerRecord", () => {
  it("cuenta victorias, derrotas, empates, byes y rivales frecuentes", () => {
    const ms = [
      M("e1", 1, "a", "b", "p1"),
      M("e1", 2, "c", "a", "p1"),
      M("e1", 3, "a", null, null),
      M("e2", 1, "b", "a", "tie"),
      M("e2", 2, "a", "b", "p2"),
      M("e2", 3, "a", "c", null), // sin confirmar: no cuenta
    ];
    const r = playerRecord(ms, "a");
    expect(r.total).toEqual({ wins: 2, losses: 2, ties: 1 });
    expect(r.byes).toBe(1);
    expect(r.opponents[0]).toMatchObject({ id: "b", games: 3, wins: 1, losses: 1, ties: 1 });
    expect(r.opponents[1]).toMatchObject({ id: "c", games: 1, losses: 1 });
  });
});

describe("archetypeStats", () => {
  it("agrupa nombres parecidos y calcula uso, top 8 y récord", () => {
    const decks = [
      { eventId: "e1", playerId: "a", archetype: "Charizard ex", rank: 1 },
      { eventId: "e1", playerId: "b", archetype: "charizard  EX ", rank: 9 },
      { eventId: "e1", playerId: "c", archetype: "Gardevoir", rank: 2 },
      { eventId: "e2", playerId: "a", archetype: "Gardevoir", rank: 3 },
    ];
    const ms = [M("e1", 1, "a", "c", "p1"), M("e1", 2, "b", "c", "p2"), M("e1", 3, "a", "b", "tie"), M("e2", 1, "a", "z", "p1")];
    const s = archetypeStats(decks, ms);
    // Mismo uso: desempata por entradas al top 8.
    expect(s[0]).toMatchObject({ name: "Gardevoir", decks: 2, top8: 2, wins: 2, losses: 1 });
    expect(s[1]).toMatchObject({ name: "Charizard ex", decks: 2, top8: 1, wins1st: 1, wins: 1, losses: 1, ties: 2 });
    expect(s[1].share).toBe(0.5);
  });
});

describe("monthlyReport", () => {
  it("separa por mes en hora argentina y marca jugadores nuevos", () => {
    const att = [
      { eventId: "e1", playerId: "a", startsAt: "2026-11-28T22:00:00Z" },
      { eventId: "e1", playerId: "b", startsAt: "2026-11-28T22:00:00Z" },
      // 1 de diciembre 01:00 UTC = 30 de noviembre 22:00 en Argentina
      { eventId: "e2", playerId: "a", startsAt: "2026-12-01T01:00:00Z" },
      { eventId: "e3", playerId: "a", startsAt: "2026-12-05T22:00:00Z" },
      { eventId: "e3", playerId: "c", startsAt: "2026-12-05T22:00:00Z" },
    ];
    const credits = [
      { amount: 3000, createdAt: "2026-12-05T23:00:00Z" },
      { amount: -1000, createdAt: "2026-12-06T15:00:00Z" },
    ];
    const [dic, nov] = monthlyReport(att, credits);
    expect(nov).toMatchObject({ month: "2026-11", events: 2, attendance: 3, unique: 2, newPlayers: 2 });
    expect(dic).toMatchObject({ month: "2026-12", events: 1, attendance: 2, unique: 2, newPlayers: 1, creditsGiven: 3000, creditsRedeemed: 1000 });
  });
});
