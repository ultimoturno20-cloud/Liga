import { describe, expect, it } from "vitest";
import { playerStats, type PlayerEvent } from "./playerStats";
import type { PlayedMatch } from "./stats";

const M = (eventId: string, round: number, p1: string, p2: string | null, result: PlayedMatch["result"]): PlayedMatch => ({ eventId, round, p1, p2, result });
const E = (eventId: string, startsAt: string, rank: number | null, leagueId = "L1", finished = true): PlayerEvent => ({
  eventId,
  startsAt,
  rank,
  finished,
  leagueId,
  leagueName: leagueId === "L1" ? "Liga Local" : "Liga Live",
  leagueKind: leagueId === "L1" ? "local" : "live",
});

describe("playerStats", () => {
  const events = [
    E("e1", "2026-11-06T23:00:00Z", 2),
    E("e2", "2026-11-13T23:00:00Z", 12),
    E("e3", "2026-11-20T23:00:00Z", 5, "L2"),
    E("e4", "2026-11-27T23:00:00Z", 1, "L2"),
  ];
  // Desordenadas a propósito: el cálculo tiene que ordenar por fecha y ronda.
  const matches = [
    M("e4", 2, "a", "c", "p1"),
    M("e1", 1, "a", "b", "p1"),
    M("e1", 2, "a", "c", "p1"),
    M("e1", 3, "a", null, null), // bye: cuenta en récord, no en rachas
    M("e2", 1, "b", "a", "p1"),
    M("e2", 2, "a", "c", "tie"),
    M("e3", 1, "a", "b", "p1"),
    M("e3", 2, "c", "a", "p2"),
    M("e4", 1, "b", "a", "p2"),
    M("e4", 3, "a", "b", null), // sin confirmar
  ];
  const decks = [
    { eventId: "e1", archetype: "Charizard ex" },
    { eventId: "e2", archetype: "charizard  EX" },
    { eventId: "e3", archetype: "Gardevoir" },
    { eventId: "e4", archetype: "Charizard ex" },
  ];
  const s = playerStats("a", matches, events, decks);

  it("arma la forma reciente sin byes, en orden", () => {
    expect(s.form).toEqual(["w", "w", "l", "t", "w", "w", "w", "w"]);
  });

  it("calcula rachas de partidas y de top 8", () => {
    expect(s.current).toEqual({ kind: "w", length: 4 });
    expect(s.bestWinStreak).toBe(4);
    expect(s.bestUnbeaten).toBe(5);
    expect(s.bestTop8Run).toBe(2);
    expect(s.currentTop8Run).toBe(2);
  });

  it("agrupa mazos por nombre y suma su récord", () => {
    expect(s.decks[0]).toMatchObject({ name: "Charizard ex", events: 3, wins: 5, losses: 1, ties: 1, bestRank: 1, top8: 2 });
    expect(s.decks[1]).toMatchObject({ name: "Gardevoir", events: 1, wins: 2, losses: 0, bestRank: 5 });
  });

  it("separa el récord por liga", () => {
    expect(s.leagues.map((l) => l.leagueId)).toEqual(["L2", "L1"]); // mismo nro de fechas: orden alfabético
    expect(s.leagues[1]).toMatchObject({ events: 2, wins: 3, losses: 1, ties: 1, top8: 1, bestRank: 2 });
    expect(s.leagues[0]).toMatchObject({ events: 2, wins: 4, losses: 0, wins1st: 1, bestRank: 1 });
  });

  it("no rompe sin datos", () => {
    const empty = playerStats("z", [], [], []);
    expect(empty.current).toBeNull();
    expect(empty.form).toEqual([]);
    expect(empty.decks).toEqual([]);
  });
});
