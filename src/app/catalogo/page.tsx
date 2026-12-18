import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/data";
import { fmtDateShort, money } from "@/lib/format";
import {
  KIND_LABEL, PRODUCT_COLS, REDEMPTION_LABEL, STORE_PAGE_SIZE, conditionLabel, filterStoreItems, productImageUrl, storeItemDetail,
  type Product, type ProductKind, type RedemptionStatus, type StoreItem,
} from "@/lib/catalog";
import { CancelButton, RedeemButton } from "./Redeem";

export const metadata: Metadata = { title: "Catálogo" };

export default function CatalogoPage({ searchParams }: PageProps<"/catalogo">) {
  return (
    <Suspense fallback={<p className="empty">Cargando catálogo…</p>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/catalogo">["searchParams"] }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const kind: ProductKind = one(sp.tipo) === "singles" ? "single" : "sealed";
  const q = one(sp.q).trim().slice(0, 80);
  const cat = one(sp.cat);
  const page = Math.max(1, Number.parseInt(one(sp.p), 10) || 1);
  const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);
  const pid = user?.playerId ?? null;
  const [{ data: products }, storeRes, balanceRes, mineRes] = await Promise.all([
    supabase.from("products").select(PRODUCT_COLS).eq("active", true).order("sort").order("name"),
    supabase.rpc("store_catalog"),
    pid ? supabase.from("credit_transactions").select("amount").eq("player_id", pid) : Promise.resolve({ data: [] as { amount: number }[] }),
    pid
      ? supabase.from("redemptions").select("id, price, status, note, created_at, item_name, products(name)").eq("player_id", pid).order("created_at", { ascending: false }).limit(20)
      : Promise.resolve({ data: [] }),
  ]);
  const balance = (balanceRes.data ?? []).reduce((s, t) => s + t.amount, 0);
  const all = (products ?? []) as Product[];
  const store = (Array.isArray(storeRes.data) ? storeRes.data : []) as StoreItem[];
  const count = (k: ProductKind) => all.filter((p) => p.kind === k).length + (k === "single" ? store.length : 0);
  const list = all.filter((p) => p.kind === kind);
  const cats = [...new Set(list.map((p) => p.category))];
  type Mine = { id: string; price: number; status: RedemptionStatus; note: string | null; created_at: string; item_name: string | null; products: { name: string } | null };
  const mine = (mineRes.data ?? []) as unknown as Mine[];

  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>Canjeá tus créditos de tienda</p>
          <h1>Catálogo</h1>
          {user && <h2 style={{ marginTop: 6 }}>Tenés {money(balance)} en créditos</h2>}
        </div>
        {user && <Link className="btn" href="/creditos">Ver mis movimientos</Link>}
      </div>

      <nav className="seg kinds" aria-label="Tipo de producto">
        {(Object.keys(KIND_LABEL) as ProductKind[]).map((k) => (
          <Link key={k} href={k === "single" ? "/catalogo?tipo=singles" : "/catalogo"} aria-current={k === kind ? "page" : undefined} replace scroll={false}>
            {KIND_LABEL[k]} <span className="note">{count(k)}</span>
          </Link>
        ))}
      </nav>

      {cats.map((c) => (
        <section key={c} className="card">
          <h3>{c}</h3>
          <ul className="products">
            {list.filter((p) => p.category === c).map((p) => {
              const img = productImageUrl(p.image_path);
              const soldOut = p.stock !== null && p.stock < 1;
              return (
                <li key={p.id} className={soldOut ? "out" : ""}>
                  <div className="pimg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {img ? <img src={img} alt={p.name} loading="lazy" /> : <span aria-hidden="true">{p.kind === "single" ? "🃏" : "🎁"}</span>}
                  </div>
                  <div className="pbody">
                    <b>{p.name}</b>
                    {p.description && <span className="note">{p.description}</span>}
                    <span className="price">{money(p.price)}</span>
                    {p.stock !== null && <span className="note">{soldOut ? "Sin stock" : `Quedan ${p.stock}`}</span>}
                    <RedeemButton id={p.id} name={p.name} price={p.price} canAfford={balance >= p.price} soldOut={soldOut} loggedIn={!!pid} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {kind === "single" && (
        <StoreStock items={store} failed={!!storeRes.error} q={q} cat={cat} page={page} balance={balance} loggedIn={!!pid} />
      )}

      {!list.length && (kind === "sealed" || (!store.length && !storeRes.error)) && (
        <section className="card"><p className="empty">{kind === "single" ? "Todavía no hay singles en el catálogo." : "Todavía no hay productos sellados en el catálogo."}</p></section>
      )}

      {mine.length > 0 && (
        <section className="card">
          <h3>Tus canjes</h3>
          <table>
            <tbody>
              {mine.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDateShort(r.created_at)}</td>
                  <td><b>{r.products?.name ?? r.item_name}</b><div className="note">{REDEMPTION_LABEL[r.status]}{r.note ? ` · ${r.note}` : ""}</div></td>
                  <td className="n">{money(r.price)}</td>
                  <td className="n">{r.status === "pending" && <CancelButton id={r.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

/** Cartas del stock de la tienda, con buscador, filtro por tipo y páginas. */
function StoreStock({ items, failed, q, cat, page, balance, loggedIn }: { items: StoreItem[]; failed: boolean; q: string; cat: string; page: number; balance: number; loggedIn: boolean }) {
  if (failed) return <section className="card"><h3>Cartas de la tienda</h3><p className="err">No pudimos cargar el stock de la tienda. Probá de nuevo en un rato.</p></section>;
  if (!items.length) return null;
  const categories = [...new Set(items.map((i) => i.category).filter(Boolean))].sort();
  const found = filterStoreItems(items, q, cat);
  const pages = Math.max(1, Math.ceil(found.length / STORE_PAGE_SIZE));
  const current = Math.min(page, pages);
  const shown = found.slice((current - 1) * STORE_PAGE_SIZE, current * STORE_PAGE_SIZE);
  const href = (o: { cat?: string; p?: number; q?: string }) => {
    const params = new URLSearchParams({ tipo: "singles" });
    const text = o.q ?? q;
    if (text) params.set("q", text);
    const c = o.cat ?? cat;
    if (c) params.set("cat", c);
    if (o.p && o.p > 1) params.set("p", String(o.p));
    return `/catalogo?${params}`;
  };

  return (
    <section className="card">
      <h3>Cartas de la tienda <span className="note">{items.length} disponibles</span></h3>
      <p className="note">Cartas sueltas del stock del local. 1 crédito = $1. Al canjear la carta queda separada para vos y la retirás en el local.</p>
      <form className="row storesearch" action="/catalogo">
        <input type="hidden" name="tipo" value="singles" />
        {cat && <input type="hidden" name="cat" value={cat} />}
        <input type="search" name="q" defaultValue={q} placeholder="Buscar carta o expansión" aria-label="Buscar carta" />
        <button className="pri">Buscar</button>
        {q && <Link className="btn" href={href({ q: "" })}>Limpiar</Link>}
      </form>
      {categories.length > 1 && (
        <div className="chips storecats">
          <Link href={href({ cat: "" })} aria-current={!cat ? "page" : undefined} scroll={false}>Todas</Link>
          {categories.map((c) => (
            <Link key={c} href={href({ cat: c })} aria-current={c === cat ? "page" : undefined} scroll={false}>{c}</Link>
          ))}
        </div>
      )}
      {shown.length ? (
        <ul className="products cards">
          {shown.map((i) => (
            <li key={i.id}>
              <div className="pimg cardimg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.image_url ? <img src={i.image_url} alt={i.name} loading="lazy" /> : <span aria-hidden="true">🃏</span>}
              </div>
              <div className="pbody">
                <b>{i.name}</b>
                <span className="note" title={conditionLabel(i.condition)}>{storeItemDetail(i)}</span>
                <span className="price">{money(i.price)}</span>
                <span className="note">{i.available === 1 ? "Queda 1" : `Quedan ${i.available}`}</span>
                <RedeemButton id={i.id} name={i.name} price={i.price} canAfford={balance >= i.price} soldOut={false} loggedIn={loggedIn} store />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">No encontramos cartas con esa búsqueda.</p>
      )}
      {pages > 1 && (
        <nav className="row pager" aria-label="Páginas">
          {current > 1 && <Link className="btn" href={href({ p: current - 1 })}>← Anterior</Link>}
          <span className="note">Página {current} de {pages} · {found.length} cartas</span>
          {current < pages && <Link className="btn" href={href({ p: current + 1 })}>Siguiente →</Link>}
        </nav>
      )}
    </section>
  );
}
