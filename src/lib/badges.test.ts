import { describe, expect, it } from "vitest";
import { computeBadges } from "./badges";

describe("computeBadges", () => {
  it("otorga campeón, invicto, doble agente y calcula progreso", () => {
    const b = computeBadges("a", {
      events: [
        { eventId: "e2", kind: "live", rank: null, finished: false },
        { eventId: "e1", kind: "local", rank: 1, finished: true },
      ],
      matches: [
        { eventId: "e1", round: 1, p1: "a", p2: "b", result: "p1" },
        { eventId: "e1", round: 2, p1: "c", p2: "a", result: "tie" },
        { eventId: "e1", round: 3, p1: "a", p2: null, result: null },
        { eventId: "e2", round: 1, p1: "a", p2: "b", result: "p1" },
      ],
      decks: [{ eventId: "e1", archetype: "Lugia" }, { eventId: "e2", archetype: "lugia " }],
    });
    const got = Object.fromEntries(b.map((x) => [x.id, x]));
    expect(got.campeon.earned).toBe(true);
    expect(got.podio.earned).toBe(true);
    expect(got.invicto.earned).toBe(true);
    expect(got.doble.earned).toBe(true);
    expect(got.bicampeon).toMatchObject({ earned: false, progress: "1 de 2" });
    expect(got.fiel).toMatchObject({ earned: false, progress: "2 de 5" });
    expect(got.racha).toMatchObject({ earned: false, progress: "1 de 5" });
    expect(b[0].earned).toBe(true);
    expect(b.at(-1)!.earned).toBe(false);
  });

  it("muestra Fundador primero solo si la tiene", () => {
    const base = { events: [], matches: [], decks: [] };
    expect(computeBadges("a", base).some((b) => b.id === "fundador")).toBe(false);
    expect(computeBadges("a", { ...base, founder: true })[0]).toMatchObject({ id: "fundador", earned: true });
  });
});
