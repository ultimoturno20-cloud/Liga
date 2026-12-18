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

/** Carta del stock de la tienda (Admin 2.0) que se puede canjear. El precio es en créditos (1 crédito = $1). */
export interface StoreItem {
  id: string;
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
}

export const STORE_PAGE_SIZE = 48;

const CONDITION: Record<string, string> = { NM: "Near Mint", LP: "Lightly Played", MP: "Moderately Played", HP: "Heavily Played", DMG: "Dañada" };

/** "Expansión · #25 · Reverse Holo · NM · JP" */
export function storeItemDetail(i: StoreItem) {
  return [
    i.set_name,
    i.number && `#${i.number}`,
    i.variant !== "Normal" && i.variant,
    i.graded || i.condition,
    i.language !== "en" && i.language.toUpperCase(),
  ].filter(Boolean).join(" · ");
}

export const conditionLabel = (c: string) => CONDITION[c] ?? c;

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Filtra por texto (nombre, expansión, número, rareza) y por tipo de carta. */
export function filterStoreItems(items: StoreItem[], q: string, category: string) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  return items.filter((i) => {
    if (category && i.category !== category) return false;
    if (!words.length) return true;
    const hay = norm(`${i.name} ${i.set_name} ${i.number} ${i.rarity} ${i.variant} ${i.category}`);
    return words.every((w) => hay.includes(w));
  });
}
