import { describe, expect, it } from "vitest";
import { checkPrizes, eventPrizes, PRIZE_SPLIT, prizePool, prizesTotal, suggestPrizes } from "./prizes";

describe("eventPrizes", () => {
  it("usa los de la fecha y, si no tiene, los de la liga", () => {
    expect(eventPrizes([500, 300], [3000, 2000])).toEqual([500, 300]);
    expect(eventPrizes(null, [3000, 2000])).toEqual([3000, 2000]);
    expect(eventPrizes(undefined, [3000])).toEqual([3000]);
    expect(eventPrizes(null, null)).toEqual([]);
  });

  it("una fecha sin créditos no hereda los de la liga", () => {
    expect(eventPrizes([], [3000])).toEqual([]);
    expect(eventPrizes([0, 0], [3000])).toEqual([0, 0]);
  });
});

describe("suggestPrizes", () => {
  it("reparte el 100 %", () => {
    expect(prizesTotal(PRIZE_SPLIT)).toBe(100);
  });

  it("reproduce la Fecha 1: 30 jugadores, $6.000 de entrada y $1.000 para el juez", () => {
    const pool = prizePool(30, 6000, 1000);
    expect(pool).toBe(150000);
    expect(suggestPrizes(pool, 30)).toEqual([45000, 30000, 21000, 18000, 9000, 9000, 9000, 9000]);
    expect(suggestPrizes(pool, 30, [1, 2])).toEqual([0, 0, 21000, 18000, 9000, 9000, 9000, 9000]);
  });

  it("nunca reparte más que el pozo ni montos que no sean múltiplos de 100", () => {
    for (let players = 1; players <= 64; players++) {
      const pool = prizePool(players, 5550, 1000);
      const p = suggestPrizes(pool, players);
      expect(prizesTotal(p)).toBeLessThanOrEqual(pool);
      expect(p.every((n) => n % 100 === 0)).toBe(true);
    }
  });

  it("con menos de 8 jugadores no premia puestos que no existen", () => {
    expect(suggestPrizes(20000, 4).slice(4)).toEqual([0, 0, 0, 0]);
  });

  it("si el descuento supera la entrada, el pozo es cero", () => {
    expect(prizePool(30, 500, 1000)).toBe(0);
  });
});

describe("checkPrizes", () => {
  it("acepta montos enteros y null, y rechaza el resto", () => {
    expect(checkPrizes(null)).toBeNull();
    expect(checkPrizes([0, 21000])).toBeNull();
    expect(checkPrizes([-1])).toHaveProperty("error");
    expect(checkPrizes([10.5])).toHaveProperty("error");
    expect(checkPrizes([NaN])).toHaveProperty("error");
    expect(checkPrizes(Array(65).fill(1))).toHaveProperty("error");
  });
});
