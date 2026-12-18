import { SUPABASE_URL } from "./supabase/env";

export interface Product {
  id: string;
  name: string;
  description: string | null;
  kind: ProductKind;
  category: string;
  price: number;
  stock: number | null;
  image_path: string | null;
  active: boolean;
  sort: number;
}

export type ProductKind = "sealed" | "single";

export const KIND_LABEL: Record<ProductKind, string> = { sealed: "Sellado", single: "Singles" };

/** Subcategorías sugeridas al cargar, según el tipo. */
export const KIND_CATEGORIES: Record<ProductKind, string[]> = {
  sealed: ["Elite Trainer Box", "Sobres y blisters", "Colecciones", "Booster Box", "Accesorios"],
  single: ["Cartas ex", "Ilustraciones especiales", "Promos", "Staples de juego"],
};

export type RedemptionStatus = "pending" | "delivered" | "rejected" | "cancelled";

export const REDEMPTION_LABEL: Record<RedemptionStatus, string> = {
  pending: "Pendiente: retiralo en el local",
  delivered: "Entregado",
  rejected: "Rechazado (créditos devueltos)",
  cancelled: "Cancelado (créditos devueltos)",
};

/** URL pública de la foto del producto (bucket "products"). */
export const productImageUrl = (path: string | null | undefined) =>
  path ? `${SUPABASE_URL}/storage/v1/object/public/products/${path}` : null;

export const PRODUCT_COLS = "id, name, description, kind, category, price, stock, image_path, active, sort";

/** Carta suelta o producto sellado del stock de la tienda (Admin 2.0). El precio es en créditos (1 crédito = $1). */
export interface StoreItem {
  id: string;
  kind: ProductKind;
  name: string;
  set_name: string;
  number: string;
  rarity: string;
  variant: string;
  condition: string;
  language: string;
  graded: string;
  category: string;
  image_url: string | null;
  price: number;
  available: number;
  added_at?: string;
}

export const STORE_PAGE_SIZE = 48;

const CONDITION: Record<string, string> = { NM: "Near Mint", LP: "Lightly Played", MP: "Moderately Played", HP: "Heavily Played", DMG: "Dañada" };
export const conditionLabel = (c: string) => CONDITION[c] ?? c;

export const LANGUAGE_LABEL: Record<string, string> = { en: "Inglés", es: "Español", ja: "Japonés", pt: "Portugués", fr: "Francés", de: "Alemán", it: "Italiano", ko: "Coreano", zh: "Chino" };
export const languageLabel = (l: string) => LANGUAGE_LABEL[l] ?? l.toUpperCase();

/** Subcategoría de un sellado según su nombre (las mismas que se usan al cargar productos a mano). */
export function sealedCategory(name: string) {
  const n = name.toLowerCase();
  if (/elite trainer|\betb\b/.test(n)) return "Elite Trainer Box";
  if (/booster box|display|booster case/.test(n)) return "Booster Box";
  if (/blister|booster pack|sleeved|bundle|sobre|checklane/.test(n)) return "Sobres y blisters";
  if (/sleeves|deck box|binder|playmat|portfolio|folio|card protector/.test(n)) return "Accesorios";
  return "Colecciones";
}

/** Categoría que se muestra: el tipo de carta para singles ("Otras" si no viene) o la subcategoría del sellado. */
export const storeCategory = (i: StoreItem) => (i.kind === "sealed" ? sealedCategory(i.name) : i.category || "Otras");

/** "Expansión · #25 · Reverse Holo · NM · JA". Los sellados solo llevan expansión e idioma. */
export function storeItemDetail(i: StoreItem) {
  if (i.kind === "sealed") return [i.set_name, i.language !== "en" && languageLabel(i.language)].filter(Boolean).join(" · ");
  return [
    i.set_name,
    i.number && `#${i.number}`,
    i.variant !== "Normal" && i.variant,
    i.graded || i.condition,
    i.language !== "en" && i.language.toUpperCase(),
  ].filter(Boolean).join(" · ");
}

export type StoreSort = "precio-desc" | "precio-asc" | "nombre" | "nuevas";
export const SORT_LABEL: Record<StoreSort, string> = {
  "precio-desc": "Mayor precio",
  "precio-asc": "Menor precio",
  nombre: "Nombre (A-Z)",
  nuevas: "Recién llegadas",
};

export interface StoreFilter {
  q: string;
  cat: string;
  set: string;
  rarity: string;
  lang: string;
  sort: StoreSort;
  /** Tope de precio: el saldo del jugador cuando elige «Me alcanza». */
  max: number | null;
}

export const EMPTY_FILTER: StoreFilter = { q: "", cat: "", set: "", rarity: "", lang: "", sort: "precio-desc", max: null };

/** Lee los filtros de la URL. */
export function parseStoreFilter(sp: Record<string, string | string[] | undefined>): Omit<StoreFilter, "max"> & { afford: boolean } {
  const one = (k: string) => {
    const v = sp[k];
    return ((Array.isArray(v) ? v[0] : v) ?? "").trim().slice(0, 80);
  };
  const sort = one("orden") as StoreSort;
  return {
    q: one("q"), cat: one("cat"), set: one("exp"), rarity: one("rareza"), lang: one("idioma"),
    sort: sort in SORT_LABEL ? sort : "precio-desc",
    afford: one("alcanza") === "1",
  };
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Filtra por texto (nombre, expansión, número, rareza), categoría, expansión, rareza, idioma y precio máximo, y ordena. */
export function filterStoreItems(items: StoreItem[], f: Partial<StoreFilter>) {
  const words = norm(f.q ?? "").split(/\s+/).filter(Boolean);
  const out = items.filter((i) => {
    if (f.cat && storeCategory(i) !== f.cat) return false;
    if (f.set && i.set_name !== f.set) return false;
    if (f.rarity && i.rarity !== f.rarity) return false;
    if (f.lang && i.language !== f.lang) return false;
    if (f.max != null && i.price > f.max) return false;
    if (!words.length) return true;
    const hay = norm(`${i.name} ${i.set_name} ${i.number} ${i.rarity} ${i.variant} ${storeCategory(i)}`);
    return words.every((w) => hay.includes(w));
  });
  const byName = (a: StoreItem, b: StoreItem) => a.name.localeCompare(b.name, "es");
  const cmp: Record<StoreSort, (a: StoreItem, b: StoreItem) => number> = {
    "precio-desc": (a, b) => b.price - a.price || byName(a, b),
    "precio-asc": (a, b) => a.price - b.price || byName(a, b),
    nombre: byName,
    nuevas: (a, b) => (b.added_at ?? "").localeCompare(a.added_at ?? "") || byName(a, b),
  };
  return out.sort(cmp[f.sort ?? "precio-desc"]);
}

/** Opciones de cada filtro, con cuántos hay, a partir de la lista. */
export function filterOptions(items: StoreItem[]) {
  const count = (pick: (i: StoreItem) => string) => {
    const m = new Map<string, number>();
    for (const i of items) {
      const k = pick(i);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "es")).map(([value, n]) => ({ value, n }));
  };
  return { cats: count(storeCategory), sets: count((i) => i.set_name), rarities: count((i) => (i.rarity === "None" ? "" : i.rarity)), langs: count((i) => i.language) };
}
