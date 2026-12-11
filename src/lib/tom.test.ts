import { describe, expect, it } from "vitest";
import { parseTdf } from "./tom";

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<tournament type="2" stage="5" version="1.7" gametype="TRADING_CARD_GAME" mode="LEAGUECHALLENGE">
<data><name>Liga Viernes Fecha 2</name><id>25-12-000123</id></data>
<players>
<player userid="1111"><firstname>Tomás</firstname><lastname>R.</lastname></player>
<player userid="2222"><firstname>Lucía</firstname><lastname>M.</lastname></player>
<player userid="3333"><firstname>Facundo</firstname><lastname>G.</lastname></player>
</players>
<pods><pod category="2"><rounds>
<round number="1"><matches>
<match outcome="1"><player1 userid="1111"/><player2 userid="2222"/><tablenumber>1</tablenumber></match>
<match outcome="5"><player userid="3333"/><tablenumber>0</tablenumber></match>
</matches></round>
<round number="2"><matches>
<match outcome="3"><player1 userid="3333"/><player2 userid="1111"/><tablenumber>1</tablenumber></match>
</matches></round>
</rounds></pod></pods></tournament>`;

describe("parseTdf", () => {
  it("lee jugadores, rondas, byes y resultados", () => {
    const t = parseTdf(SAMPLE);
    expect(t.name).toBe("Liga Viernes Fecha 2");
    expect(t.sanctionId).toBe("25-12-000123");
    expect(t.players).toHaveLength(3);
    expect(t.players[0]).toEqual({ pokemonId: "1111", name: "Tomás R." });
    expect(t.rounds).toBe(2);
    expect(t.matches).toEqual([
      { round: 1, table: 1, p1: "1111", p2: "2222", result: "p1" },
      { round: 1, table: 0, p1: "3333", p2: null, result: null },
      { round: 2, table: 1, p1: "3333", p2: "1111", result: "tie" },
    ]);
  });

  it("rechaza archivos que no son de TOM", () => {
    expect(() => parseTdf("<html></html>")).toThrow();
  });
});
