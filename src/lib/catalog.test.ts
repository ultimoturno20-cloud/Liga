import { describe, expect, it } from "vitest";
import { filterStoreItems, storeItemDetail, type StoreItem } from "./catalog";

const item = (o: Partial<StoreItem>): StoreItem => ({
  id: "1", name: "Pikachu ex", set_name: "Surging Sparks", number: "238/191", rarity: "Special Illustration Rare",
  variant: "Normal", condition: "NM", language: "en", graded: "", category: "Pokémon", image_url: null, price: 15000, available: 1, ...o,
});

describe("stock de la tienda en el catálogo", () => {
  it("arma el detalle corto", () => {
    expect(storeItemDetail(item({}))).toBe("Surging Sparks · #238/191 · NM");
    expect(storeItemDetail(item({ variant: "Reverse Holofoil", condition: "LP", language: "ja" }))).toBe("Surging Sparks · #238/191 · Reverse Holofoil · LP · JA");
    expect(storeItemDetail(item({ graded: "PSA 10" }))).toBe("Surging Sparks · #238/191 · PSA 10");
  });

  it("busca sin importar acentos ni mayúsculas, con varias palabras", () => {
    const list = [item({ id: "a" }), item({ id: "b", name: "Iono", category: "Supporters", set_name: "Paldea Evolved" })];
    expect(filterStoreItems(list, "", "").map((i) => i.id)).toEqual(["a", "b"]);
    expect(filterStoreItems(list, "PIKA sparks", "").map((i) => i.id)).toEqual(["a"]);
    expect(filterStoreItems(list, "pokemon", "").map((i) => i.id)).toEqual(["a"]);
    expect(filterStoreItems(list, "", "Supporters").map((i) => i.id)).toEqual(["b"]);
    expect(filterStoreItems(list, "pika", "Supporters")).toEqual([]);
  });
});
