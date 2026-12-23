import { describe, expect, it } from "vitest";
import { deckWarnings, formatDecklist, guessArchetype, limitlessUrl, parseDecklist } from "./decklist";

const LIVE = `Pokémon: 12
4 Dreepy TWM 128
4 Drakloak TWM 129
3 Dragapult ex TWM 130
1 Fezandipiti ex SFA 38

Trainer: 41
4 Arven SVI 166
4 Iono PAL 185
1 Pokégear 3.0 SVI 186
1 Professor's Research PR-SV 122
31 Nest Ball SVI 181

Energy: 7
4 Basic {R} Energy SVE 2
3 Basic {P} Energy SVE 5

Total Cards: 60`;

describe("parseDecklist", () => {
  it("lee el formato de TCG Live / Limitless", () => {
    const d = parseDecklist(LIVE);
    expect(d.total).toBe(60);
    expect(d.unknown).toEqual([]);
    expect(d.sections.map((s) => [s.kind, s.total])).toEqual([["pokemon", 12], ["trainer", 41], ["energy", 7]]);
    expect(d.sections[1].cards[2]).toEqual({ qty: 1, name: "Pokégear 3.0", set: "SVI", number: "186" });
    expect(d.sections[1].cards[3]).toEqual({ qty: 1, name: "Professor's Research", set: "PR-SV", number: "122" });
    expect(deckWarnings(d)).toEqual([]);
  });

  it("acepta cartas sin código y encabezados con guion", () => {
    const d = parseDecklist("Pokemon - 2\n2 Pikachu ex\nTrainers - 1\n1 Nest Ball\n5 Lightning Energy\nhola");
    expect(d.sections.map((s) => s.total)).toEqual([2, 6]);
    expect(d.sections[1].cards[1]).toEqual({ qty: 5, name: "Lightning Energy", set: null, number: null });
    expect(d.unknown).toEqual(["hola"]);
    expect(deckWarnings(d)[0]).toContain("8 cartas");
  });

  it("sin encabezados manda las energías a su sección", () => {
    const d = parseDecklist("4 Nest Ball SVI 181\n4 Basic {L} Energy SVE 4");
    expect(d.sections.map((s) => s.kind)).toEqual(["trainer", "energy"]);
  });
});

describe("formatDecklist", () => {
  it("rearma la lista con totales correctos", () => {
    const out = formatDecklist(parseDecklist("Pokémon: 99\n2 Pikachu ex SVI 63\n\n1 Nest Ball SVI 181"));
    expect(out).toBe("Pokémon: 3\n2 Pikachu ex SVI 63\n1 Nest Ball SVI 181\n\nTotal Cards: 3");
  });
});

describe("guessArchetype y limitlessUrl", () => {
  it("elige el ex con más copias", () => {
    expect(guessArchetype(parseDecklist(LIVE))).toBe("Dragapult ex");
  });
  it("arma el enlace a Limitless", () => {
    expect(limitlessUrl({ qty: 1, name: "x", set: "TWM", number: "130" })).toBe("https://limitlesstcg.com/cards/TWM/130");
    expect(limitlessUrl({ qty: 1, name: "x", set: null, number: null })).toBeNull();
  });
});
