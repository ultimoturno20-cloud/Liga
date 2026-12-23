import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireStaff } from "@/lib/data";
import { fmtDateShort, money } from "@/lib/format";
import { KIND_CATEGORIES, KIND_LABEL, PRODUCT_COLS, productImageUrl, type Product, type ProductKind, type StoreItem } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";
import { ProductForm } from "./ProductForm";
import { ResolveButtons } from "./Pending";

export const metadata: Metadata = { title: "Catálogo · Panel" };

export default function PanelCatalogoPage() {
  return (
    <Suspense fallback={<p className="empty">Cargando catálogo…</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireStaff();
  const supabase = await createClient();
  const [{ data: products }, { data: reqs }, { data: recent }, storeRes, pausedRes] = await Promise.all([
    supabase.from("products").select(PRODUCT_COLS).order("sort").order("name"),
    supabase.from("redemptions").select("id, price, created_at, item_name, item_detail, stock_item_id, products(name), players(id, display_name)").eq("status", "pending").order("created_at"),
    supabase
      .from("redemptions")
      .select("id, price, status, decided_at, item_name, products(name), players(display_name)")
      .neq("status", "pending")
      .order("decided_at", { ascending: false })
      .limit(15),
    supabase.rpc("store_catalog"),
    supabase.rpc("store_paused"),
  ]);
  const store = (Array.isArray(storeRes.data) ? storeRes.data : []) as StoreItem[];
  const list = (products ?? []) as Product[];
  const categories = Object.fromEntries(
    (Object.keys(KIND_CATEGORIES) as ProductKind[]).map((k) => [k, [...new Set([...KIND_CATEGORIES[k], ...list.filter((p) => p.kind === k).map((p) => p.category)])]]),
  ) as Record<ProductKind, string[]>;
  type Req = { id: string; price: number; created_at: string; item_name: string | null; item_detail: string | null; stock_item_id: string | null; products: { name: string } | null; players: { id: string; display_name: string } | null };
  type Done = { id: string; price: number; status: string; decided_at: string; item_name: string | null; products: { name: string } | null; players: { display_name: string } | null };
  const pending = (reqs ?? []) as unknown as Req[];
  const done = (recent ?? []) as unknown as Done[];
  const STATUS: Record<string, string> = { delivered: "Entregado", rejected: "Rechazado", cancelled: "Cancelado por el jugador" };

  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>Panel del organizador</p>
          <h1>Catálogo de canje</h1>
        </div>
        <div className="row"><Link className="btn" href="/catalogo">Ver como jugador</Link><Link className="btn" href="/panel">Volver al panel</Link></div>
      </div>

      <section className="card">
        <h3>Pedidos para entregar {pending.length > 0 && <span className="pill">{pending.length}</span>}</h3>
        <p className="note">Los créditos ya se descontaron al pedir. Marcá «Entregado» cuando el jugador lo retira; si rechazás, se le devuelven.</p>
        {pending.length ? (
          <table>
            <tbody>
              {pending.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDateShort(r.created_at)}</td>
                  <td><b>{r.products?.name ?? r.item_name}</b>{r.stock_item_id && <div className="note">Stock de la tienda{r.item_detail ? ` · ${r.item_detail}` : ""}</div>}<div className="note">{r.players ? <Link href={`/jugadores/${r.players.id}`}>{r.players.display_name}</Link> : "-"} · {money(r.price)}</div></td>
                  <td className="n"><ResolveButtons id={r.id} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="empty">No hay pedidos pendientes.</p>}
      </section>

      <section className="card">
        <h3>Stock de la tienda</h3>
        {pausedRes.data === true ? (
          <p className="note">
            <b>Pausado.</b> Los jugadores no ven el stock ni pueden canjear cartas nuevas; los canjes ya pedidos se pueden entregar o rechazar.
            Para reactivarlo hay que poner <code>paused = false</code> en <code>private.store_link</code> (pedíselo a Claude).
          </p>
        ) : storeRes.error ? (
          <p className="err">No se pudo leer el stock del Admin 2.0: {storeRes.error.message}</p>
        ) : (
          <p className="note">
            {store.length
              ? `Conectado: ${store.length} cartas del stock aparecen en Catálogo → Singles con el precio de venta de la tienda (1 crédito = $1).`
              : "No hay cartas del stock para mostrar (o la tienda todavía no está conectada)."}{" "}
            Al canjear, la carta queda reservada en el Admin 2.0; al marcarla «Entregado» sale del stock, y si la rechazás se libera.
            Para sacar una carta del catálogo, destildá «Mostrar en la tienda» en su ficha del Admin 2.0.
          </p>
        )}
      </section>

      <section className="card">
        <h3>Agregar producto</h3>
        <ProductForm categories={categories} />
      </section>

      <section className="card">
        <h3>Productos <span className="note">{list.filter((p) => p.active).length} visibles de {list.length}</span></h3>
        {list.length ? (
          <ul className="plist">
            {list.map((p) => (
              <li key={p.id}>
                <details>
                  <summary>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {productImageUrl(p.image_path) ? <img src={productImageUrl(p.image_path)!} alt="" /> : <span className="ph">🎁</span>}
                    <span><b>{p.name}</b><span className="note"> · {KIND_LABEL[p.kind]} · {p.category}</span></span>
                    <span className="n"><b>{money(p.price)}</b></span>
                    <span className="note">{p.stock === null ? "Sin límite" : `Stock ${p.stock}`}</span>
                    <span className={`pill ${p.active ? "ok" : ""}`}>{p.active ? "Visible" : "Oculto"}</span>
                  </summary>
                  <ProductForm product={p} categories={categories} />
                </details>
              </li>
            ))}
          </ul>
        ) : <p className="empty">Todavía no hay productos.</p>}
      </section>

      {done.length > 0 && (
        <section className="card">
          <h3>Últimos canjes cerrados</h3>
          <table>
            <tbody>
              {done.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDateShort(r.decided_at)}</td>
                  <td>{r.products?.name ?? r.item_name}<div className="note">{r.players?.display_name}</div></td>
                  <td className="n">{money(r.price)}</td>
                  <td>{STATUS[r.status] ?? r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
