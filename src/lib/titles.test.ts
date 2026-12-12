import { describe, expect, it } from "vitest";
import { TITLES, titleText, titleUnlocked } from "./titles";
import { computeBadges } from "./badges";

describe("títulos", () => {
  it("los libres se pueden elegir sin insignias", () => {
    expect(titleUnlocked("dragones", new Set())).toBe(true);
    expect(titleText("dragones")).toBe("Domador de dragones");
  });
  it("los de insignia necesitan la insignia", () => {
    expect(titleUnlocked("campeon", new Set())).toBe(false);
    expect(titleUnlocked("campeon", new Set(["campeon"]))).toBe(true);
    expect(titleUnlocked("fundador", new Set(["campeon"]))).toBe(false);
  });
  it("ids desconocidos no valen", () => {
    expect(titleUnlocked("inventado", new Set())).toBe(false);
    expect(titleText("inventado")).toBeNull();
  });
  it("cada insignia referida existe y los ids son válidos para la base", () => {
    const badgeIds = new Set(computeBadges("x", { events: [], matches: [], decks: [], founder: true }).map((b) => b.id));
    for (const t of TITLES) {
      expect(t.id).toMatch(/^[a-z0-9-]{1,40}$/);
      if (t.badge) expect(badgeIds.has(t.badge)).toBe(true);
    }
    expect(new Set(TITLES.map((t) => t.id)).size).toBe(TITLES.length);
  });
});
