import { describe, expect, it } from "vitest";
import { TITLES, cleanMotto, shownTitle, titleText, titleUnlocked } from "./titles";
import { computeBadges } from "./badges";

describe("títulos", () => {
  it("la frase libre se limpia y se limita", () => {
    expect(cleanMotto("  Domador   de dragones ")).toEqual({ motto: "Domador de dragones" });
    expect(cleanMotto("   ")).toEqual({ motto: null });
    expect(cleanMotto("x".repeat(41))).toHaveProperty("error");
    expect(cleanMotto("seguime en www.algo.com")).toHaveProperty("error");
  });
  it("se muestra el título especial si hay, si no la frase", () => {
    expect(shownTitle({ title: "campeon", motto: "Hola" })).toEqual({ text: "Campeón del viernes", color: "oro" });
    expect(shownTitle({ title: null, motto: "Hola" })).toEqual({ text: "Hola", color: null });
    expect(shownTitle({ title: "viejo-id", motto: null })).toBeNull();
    expect(titleText("campeon")).toBe("Campeón del viernes");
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
