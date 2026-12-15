import { describe, expect, it } from "vitest";
import { checkinNotice, newEventNotice, resultNotices } from "./notices";
import type { Record } from "./swiss";

const rec = (id: string, name: string, w: number, l: number, t = 0): Record => ({
  id, name, wins: w, losses: l, ties: t, points: w * 3 + t, opponents: [], omw: 0, oomw: 0, dropped: false,
});

describe("avisos", () => {
  it("fecha nueva con día y hora de Argentina", () => {
    const m = newEventNotice({ id: "e1", leagueId: "L", leagueName: "Liga Estándar", number: 4, startsAt: "2026-12-18T22:00:00Z" });
    expect(m.title).toBe("Nueva fecha: Liga Estándar");
    expect(m.body).toContain("Fecha 4, viernes 18/12 a las 19:00");
    expect(m.url).toBe("/ligas/L");
  });

  it("check-in abierto", () => {
    const m = checkinNotice({ id: "e1", leagueId: "L", leagueName: "Liga", number: 2 });
    expect(m.title).toBe("Check-in abierto: fecha 2");
  });

  it("resultado por jugador con puesto, récord y créditos", () => {
    const table = [rec("a", "Ana", 3, 0), rec("b", "Beto", 2, 1), rec("c", "Caro", 0, 3)];
    const m = resultNotices({ id: "e1", leagueId: "L", number: 3 }, table, new Map([["a", 100], ["b", 50]]));
    expect(m.get("a")!.title).toBe("🏆 Fecha 3: ¡campeón!");
    expect(m.get("a")!.body).toBe("Terminaste 1.º de 3 con 3-0-0 (9 pts). Sumaste 100 créditos. ¡Ganaste la fecha!");
    expect(m.get("b")!.body).toBe("Terminaste 2.º de 3 con 2-1-0 (6 pts). Sumaste 50 créditos. Ganó Ana.");
    expect(m.get("c")!.title).toBe("Fecha 3 terminada · 3.º puesto");
    expect(m.get("c")!.body).not.toContain("créditos");
    expect(m.get("c")!.url).toBe("/ligas/L/tabla");
  });
});
