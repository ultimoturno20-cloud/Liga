import { describe, expect, it } from "vitest";
import { filterOptions, filterStoreItems, parseStoreFilter, sealedCategory, storeCategory, storeItemDetail, type StoreItem } from "./catalog";

const item = (o: Partial<StoreItem>): StoreItem => ({
  id: "1", kind: "single", name: "Pikachu ex", set_name: "Surging Sparks", number: "238/191", rarity: "Special Illustration Rare",
  variant: "Normal", condition: "NM", language: "en", graded: "", category: "Pokémon", image_url: null, price: 15000, available: 1, ...o,
});

describe("stock de la tienda en el catálogo", () => {
  it("arma el detalle corto", () => {
    expect(storeItemDetail(item({}))).toBe("Surging Sparks · #238/191 · NM");
    expect(storeItemDetail(item({ variant: "Reverse Holofoil", condition: "LP", language: "ja" }))).toBe("Surging Sparks · #238/191 · Reverse Holofoil · LP · JA");
    expect(storeItemDetail(item({ graded: "PSA 10" }))).toBe("Surging Sparks · #238/191 · PSA 10");
  });

  it("los sellados no muestran condición ni número y van en su subcategoría", () => {
    const etb = item({ kind: "sealed", name: "Delta Reign Elite Trainer Box", set_name: "Delta Reign", number: "", category: "" });
    expect(storeItemDetail(etb)).toBe("Delta Reign");
    expect(storeItemDetail({ ...etb, language: "ja" })).toBe("Delta Reign · Japonés");
    expect(storeCategory(etb)).toBe("Elite Trainer Box");
    expect(sealedCategory("30th Celebration Ultra-Premium Collection [Day]")).toBe("Colecciones");
    expect(sealedCategory("Prismatic Evolutions Booster Bundle")).toBe("Sobres y blisters");
    expect(sealedCategory("Surging Sparks Booster Box")).toBe("Booster Box");
    expect(storeCategory(item({ category: "" }))).toBe("Otras");
  });

  it("busca sin importar acentos ni mayúsculas, con varias palabras", () => {
    const list = [item({ id: "a" }), item({ id: "b", name: "Iono", category: "Supporters", set_name: "Paldea Evolved" })];
    expect(filterStoreItems(list, {}).map((i) => i.id)).toEqual(["b", "a"]);
    expect(filterStoreItems(list, { q: "PIKA sparks" }).map((i) => i.id)).toEqual(["a"]);
    expect(filterStoreItems(list, { q: "pokemon" }).map((i) => i.id)).toEqual(["a"]);
    expect(filterStoreItems(list, { cat: "Supporters" }).map((i) => i.id)).toEqual(["b"]);
    expect(filterStoreItems(list, { q: "pika", cat: "Supporters" })).toEqual([]);
  });

  it("filtra por expansión, rareza, idioma y lo que alcanza, y ordena", () => {
    const list = [
      item({ id: "a", price: 30000, added_at: "2026-12-01" }),
      item({ id: "b", name: "Iono", price: 5000, set_name: "Paldea Evolved", rarity: "Ultra Rare", language: "es", added_at: "2026-12-10" }),
      item({ id: "c", name: "Arven", price: 12000, added_at: "2026-11-01" }),
    ];
    expect(filterStoreItems(list, { max: 12000 }).map((i) => i.id)).toEqual(["c", "b"]);
    expect(filterStoreItems(list, { set: "Paldea Evolved" }).map((i) => i.id)).toEqual(["b"]);
    expect(filterStoreItems(list, { rarity: "Ultra Rare" }).map((i) => i.id)).toEqual(["b"]);
    expect(filterStoreItems(list, { lang: "es" }).map((i) => i.id)).toEqual(["b"]);
    expect(filterStoreItems(list, { sort: "precio-asc" }).map((i) => i.id)).toEqual(["b", "c", "a"]);
    expect(filterStoreItems(list, { sort: "nombre" }).map((i) => i.id)).toEqual(["c", "b", "a"]);
    expect(filterStoreItems(list, { sort: "nuevas" }).map((i) => i.id)).toEqual(["b", "a", "c"]);
    expect(filterOptions(list).sets).toEqual([{ value: "Paldea Evolved", n: 1 }, { value: "Surging Sparks", n: 2 }]);
  });

  it("lee los filtros de la URL", () => {
    expect(parseStoreFilter({ q: " iono ", exp: "Paldea Evolved", orden: "x", alcanza: "1" })).toMatchObject({ q: "iono", set: "Paldea Evolved", sort: "precio-desc", afford: true });
  });
});
