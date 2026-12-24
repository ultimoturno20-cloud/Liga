import { describe, expect, it } from "vitest";
import { claimId, claimResultPath, claimSignupPath, safeNext } from "./claim";

const ID = "aaaaaaaa-0000-4000-8000-000000000001";

describe("reclamar perfil", () => {
  it("solo acepta un id de jugador", () => {
    expect(claimId(ID)).toBe(ID);
    expect(claimId("1234567")).toBeNull();
    expect(claimId(`${ID}&next=//otro.com`)).toBeNull();
    expect(claimId([ID])).toBeNull();
    expect(claimId(undefined)).toBeNull();
  });
  it("arma los links con el id público", () => {
    expect(claimSignupPath(ID)).toBe(`/login?modo=registro&jugador=${ID}`);
    expect(claimResultPath(ID)).toBe(`/jugadores/${ID}?reclamo=1`);
  });
  it("no manda a otro sitio después de entrar", () => {
    expect(safeNext("/perfil#nombre")).toBe("/perfil#nombre");
    expect(safeNext("//otro.com")).toBe("/ligas");
    expect(safeNext("/\\otro.com")).toBe("/ligas");
    expect(safeNext("https://otro.com")).toBe("/ligas");
    expect(safeNext(null)).toBe("/ligas");
  });
});
