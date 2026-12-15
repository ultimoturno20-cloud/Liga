import { describe, expect, it } from "vitest";
import { seasonPodium, seasonPrizeReason } from "./season";

const row = (n: number, points: number) => ({ playerId: `p${n}`, name: `Jugador ${n}`, points, events: 3, wins: 0 });

describe("seasonPodium", () => {
  it("corta en el top 8 y asigna el premio de cada puesto", () => {
    const table = Array.from({ length: 12 }, (_, i) => row(i + 1, 100 - i * 5));
    const top = seasonPodium(table, [10000, 6000, 4000]);
    expect(top).toHaveLength(8);
    expect(top.map((p) => p.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(top.map((p) => p.prize)).toEqual([10000, 6000, 4000, 0, 0, 0, 0, 0]);
    expect(top[7].playerId).toBe("p8");
  });

  it("con menos de 8 jugadores devuelve los que hay", () => {
    expect(seasonPodium([row(1, 30), row(2, 20)], [5000, 3000, 1000])).toHaveLength(2);
  });

  it("marca los puestos que se definieron por desempate", () => {
    const top = seasonPodium([row(1, 50), row(2, 40), row(3, 40), row(4, 10)], []);
    expect(top.map((p) => p.tiebreak)).toEqual([false, true, true, false]);
  });

  it("marca el empate con el 9.º aunque quede afuera", () => {
    const table = Array.from({ length: 9 }, (_, i) => row(i + 1, i === 8 ? 65 : 100 - i * 5));
    expect(seasonPodium(table, []).at(-1)!.tiebreak).toBe(true);
  });

  it("ignora premios negativos", () => {
    expect(seasonPodium([row(1, 10)], [-500])[0].prize).toBe(0);
  });
});

describe("seasonPrizeReason", () => {
  it("nombra al campeón y al resto por puesto", () => {
    expect(seasonPrizeReason(1, "Liga Local 2026")).toBe("Campeón de la temporada, Liga Local 2026");
    expect(seasonPrizeReason(3, "Liga Local 2026")).toBe("3.º puesto de la temporada, Liga Local 2026");
  });
});
