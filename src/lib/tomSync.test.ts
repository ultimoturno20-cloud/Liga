import { describe, expect, it } from "vitest";
import { planTomSync, type DbMatch, type FileMatch } from "./tomSync";

const f = (p1: string, p2: string | null, result: FileMatch["result"], table: number | null = 1): FileMatch => ({
  p1, p2, result, table, confirmed: p2 === null || result !== null,
});
const d = (id: string, p1: string, p2: string | null, result: DbMatch["result"], confirmed: boolean, table: number | null = 1): DbMatch => ({ id, p1, p2, result, confirmed, table });

describe("planTomSync", () => {
  it("crea las rondas nuevas y no toca las que no cambiaron", () => {
    const db = new Map([[1, [d("m1", "a", "b", "p1", true), d("m2", "c", null, null, true, null)]]]);
    const file = new Map([
      [1, [f("a", "b", "p1"), f("c", null, null, null)]],
      [2, [f("a", "c", null), f("b", null, null, null)]],
    ]);
    const [r1, r2] = planTomSync(db, file);
    expect(r1).toEqual({ number: 1, create: false, replace: false, insert: [], update: [] });
    expect(r2.create).toBe(true);
    expect(r2.insert).toHaveLength(2);
  });

  it("actualiza resultados cargados en TOM y da vuelta si los jugadores están invertidos", () => {
    const db = new Map([[2, [d("m1", "a", "b", null, false), d("m2", "d", "c", null, false, 2)]]]);
    const file = new Map([[2, [f("a", "b", "p2"), f("c", "d", "p1", 2)]]]);
    const [r] = planTomSync(db, file);
    expect(r.update).toEqual([
      { id: "m1", table: 1, result: "p2", confirmed: true },
      { id: "m2", table: 2, result: "p2", confirmed: true },
    ]);
  });

  it("respeta lo confirmado en la web si TOM todavía no tiene el resultado", () => {
    const db = new Map([[3, [d("m1", "a", "b", "tie", true)]]]);
    const file = new Map([[3, [f("a", "b", null)]]]);
    expect(planTomSync(db, file)[0].update).toEqual([]);
  });

  it("reemplaza la ronda si TOM la volvió a emparejar", () => {
    const db = new Map([[1, [d("m1", "a", "b", null, false), d("m2", "c", "d", null, false)]]]);
    const file = new Map([[1, [f("a", "c", null), f("b", "d", null)]]]);
    const [r] = planTomSync(db, file);
    expect(r.replace).toBe(true);
    expect(r.insert).toHaveLength(2);
  });
});
