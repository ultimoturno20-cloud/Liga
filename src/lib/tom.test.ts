import { describe, expect, it } from "vitest";
import { parseTdf } from "./tom";

// Misma estructura que los .tdf reales de TOM 1.74 (datos inventados).
const SAMPLE = `﻿<?xml version="1.0" encoding="UTF-8"?>
<tournament type="2" stage="4" version="1.74" gametype="TRADING_CARD_GAME" mode="LEAGUECHALLENGE">
  <data>
    <name>Liga Viernes Fecha 2</name>
    <id>25-12-000123</id>
    <city>Buenos Aires</city>
    <roundtime>50</roundtime>
    <organizer popid="9999" name="Ultimo Turno"/>
    <startdate>12/12/2026</startdate>
  </data>
  <timeelapsed>100</timeelapsed>
  <players>
    <player userid="1111"><firstname>Tomás</firstname><lastname>R.</lastname><birthdate>02/27/2001</birthdate><starter>true</starter></player>
    <player userid="2222"><firstname>Lucía</firstname><lastname>M.</lastname><birthdate>02/27/1999</birthdate></player>
    <player userid="3333"><firstname>Facundo</firstname><lastname>G.</lastname><birthdate>02/27/2015</birthdate></player>
    <player userid="4444"><firstname>Sofía</firstname><lastname>D.</lastname><birthdate>02/27/1998</birthdate></player>
  </players>
  <pods>
    <pod category="10" stage="0">
      <poddata><startingtable>1</startingtable><subgroupcount>1</subgroupcount></poddata>
      <subgroups><subgroup number="1"><players><player userid="1111" /><player userid="2222" /></players></subgroup></subgroups>
      <rounds>
        <round number="1" type="2" stage="6" >
          <timeleft>0</timeleft>
          <matches>
            <match outcome="1"><player1 userid="1111"/><player2 userid="2222"/><timestamp>12/12/2026 20:30:00</timestamp><tablenumber>1</tablenumber></match>
            <match outcome="3"><player1 userid="3333"/><player2 userid="4444"/><tablenumber>2</tablenumber></match>
          </matches>
        </round>
        <round number="2" type="2" stage="2" >
          <matches>
            <match outcome="5"><player userid="3333"/><tablenumber>0</tablenumber></match>
            <match outcome="0"><player1 userid="1111"/><player2 userid="4444"/><tablenumber>1</tablenumber></match>
            <match outcome="9"><player1 userid="2222"/><player2 userid="3333"/><tablenumber>2</tablenumber></match>
          </matches>
        </round>
      </rounds>
    </pod>
  </pods>
  <standings>
    <pod category="2" type="finished"><player id="1111" place="1" /><player id="4444" place="2" /></pod>
    <pod category="2" type="dnf"><player id="2222" place="3" /></pod>
    <pod category="0" type="finished"><player id="3333" place="1" /></pod>
    <pod category="0" type="dnf"></pod>
  </standings>
</tournament>`;

describe("parseTdf", () => {
  const t = parseTdf(SAMPLE);

  it("lee datos, jugadores y drops", () => {
    expect(t.name).toBe("Liga Viernes Fecha 2");
    expect(t.sanctionId).toBe("25-12-000123");
    expect(t.players).toHaveLength(4);
    expect(t.players[0]).toEqual({ pokemonId: "1111", name: "Tomás R.", dropped: false });
    expect(t.players.find((p) => p.pokemonId === "2222")?.dropped).toBe(true);
    expect(t.rounds).toBe(2);
  });

  it("interpreta resultados, byes y partidas sin cargar", () => {
    expect(t.matches).toEqual([
      { round: 1, table: 1, p1: "1111", p2: "2222", result: "p1", confirmed: true },
      { round: 1, table: 2, p1: "3333", p2: "4444", result: "tie", confirmed: true },
      { round: 2, table: null, p1: "3333", p2: null, result: null, confirmed: true },
      { round: 2, table: 1, p1: "1111", p2: "4444", result: null, confirmed: false },
      { round: 2, table: 2, p1: "2222", p2: "3333", result: null, confirmed: false },
    ]);
    expect(t.warnings.join(" ")).toMatch(/2 partidas sin resultado/);
    expect(t.warnings.join(" ")).toMatch(/código desconocido \(9\)/);
  });

  it("lee las posiciones por división", () => {
    expect(t.standings).toContainEqual({ pokemonId: "1111", place: 1, division: "Masters" });
    expect(t.standings).toContainEqual({ pokemonId: "3333", place: 1, division: "Junior" });
    expect(t.warnings.join(" ")).toMatch(/división/);
  });

  it("rechaza archivos que no son de TOM", () => {
    expect(() => parseTdf("<html></html>")).toThrow();
    expect(() => parseTdf("hola")).toThrow();
  });
});
