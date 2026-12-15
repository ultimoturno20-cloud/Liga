import { describe, expect, it } from "vitest";
import { FLYER_DEFAULTS, defaultTag, flyerDate, flyerQuery, parseFlyerOptions } from "./flyer";

describe("flyerDate", () => {
  it("usa la hora de Argentina", () => {
    // 21:30 UTC = 18:30 en Buenos Aires
    expect(flyerDate("2026-12-18T21:30:00Z")).toEqual({ day: "18", weekday: "VIERNES", month: "DICIEMBRE", time: "18:30" });
  });
  it("no se pasa de día por la zona horaria", () => {
    expect(flyerDate("2026-12-19T01:00:00Z").day).toBe("18");
  });
  it("arma la etiqueta con el día", () => {
    expect(defaultTag("SÁBADO")).toBe("¡ESTE SÁBADO!");
  });
});

describe("parseFlyerOptions", () => {
  it("sin parámetros usa los valores por defecto", () => {
    expect(parseFlyerOptions(new URLSearchParams())).toEqual(FLYER_DEFAULTS);
  });
  it("ida y vuelta por la URL", () => {
    const o = { ...FLYER_DEFAULTS, costo: "$8.000", proxies: false, junto: "TCG & COFFEE" };
    expect(parseFlyerOptions(new URLSearchParams(flyerQuery(o)))).toEqual(o);
  });
  it("recorta textos largos y espacios", () => {
    const o = parseFlyerOptions(new URLSearchParams({ lugar: "  Av.   Siempre Viva 742, " + "x".repeat(100) }));
    expect(o.lugar.startsWith("Av. Siempre Viva 742, x")).toBe(true);
    expect(o.lugar.length).toBe(40);
  });
});
