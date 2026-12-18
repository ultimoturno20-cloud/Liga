"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/data";

export async function redeem(productId: string) {
  const user = await getCurrentUser();
  if (!user?.playerId) return { error: "Entrá con tu cuenta para canjear." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_redemption", { p_product: productId });
  if (error) return { error: error.message };
  revalidatePath("/catalogo");
  revalidatePath("/creditos");
  revalidatePath("/panel/catalogo");
  return { ok: true as const };
}

/** Canjear una carta del stock de la tienda: la tienda la reserva y se descuentan los créditos. */
export async function redeemStock(itemId: string) {
  const user = await getCurrentUser();
  if (!user?.playerId) return { error: "Entrá con tu cuenta para canjear." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_store_redemption", { p_item: itemId });
  if (error) return { error: error.message };
  revalidatePath("/catalogo");
  revalidatePath("/creditos");
  revalidatePath("/panel/catalogo");
  return { ok: true as const };
}

export async function cancelRedemption(id: string) {
  const user = await getCurrentUser();
  if (!user?.playerId) return { error: "Tenés que iniciar sesión" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("resolve_redemption", { p_id: id, p_status: "cancelled" });
  if (error) return { error: error.message };
  revalidatePath("/catalogo");
  revalidatePath("/creditos");
  revalidatePath("/panel/catalogo");
  return { ok: true as const };
}
