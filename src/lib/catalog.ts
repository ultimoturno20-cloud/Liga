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
