import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/data";
import { fmtDateShort, money } from "@/lib/format";
import {
  KIND_LABEL, PRODUCT_COLS, REDEMPTION_LABEL, STORE_PAGE_SIZE, conditionLabel, filterOptions, filterStoreItems, parseStoreFilter,
  productImageUrl, storeItemDetail, type Product, type ProductKind, type RedemptionStatus, type StoreItem,
} from "@/lib/catalog";
import { CancelButton, RedeemButton } from "./Redeem";
import { StoreFilters } from "./StoreFilters";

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
  const filter = parseStoreFilter(sp);
  const page = Math.max(1, Number.parseInt(one(sp.p), 10) || 1);
  const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);
  const pid = user?.playerId ?? null;
  const [{ data: products }, storeRes, pausedRes, balanceRes, mineRes] = await Promise.all([
    supabase.from("products").select(PRODUCT_COLS).eq("active", true).order("sort").order("name"),
    supabase.rpc("store_catalog"),
    supabase.rpc("store_paused"),
    pid ? supabase.from("credit_transactions").select("amount").eq("player_id", pid) : Promise.resolve({ data: [] as { amount: number }[] }),
    pid
      ? supabase.from("redemptions").select("id, price, status, note, created_at, item_name, products(name)").eq("player_id", pid).order("created_at", { ascending: false }).limit(20)
      : Promise.resolve({ data: [] }),
  ]);
  const balance = (balanceRes.data ?? []).reduce((s, t) => s + t.amount, 0);
  const afford = !!pid && filter.afford;
  const max = afford ? balance : null;
  const all = (products ?? []) as Product[];
  const store = ((Array.isArray(storeRes.data) ? storeRes.data : []) as StoreItem[]).map((i) => ({ ...i, kind: i.kind === "sealed" ? "sealed" : "single" }) as StoreItem);
  const count = (k: ProductKind) =>
    all.filter((p) => p.kind === k && (max === null || p.price <= max)).length + store.filter((i) => i.kind === k && (max === null || i.price <= max)).length;
  const list = all.filter((p) => p.kind === kind && (max === null || p.price <= max));
  const storeOfKind = store.filter((i) => i.kind === kind);
  const cats = [...new Set(list.map((p) => p.category))];
  type Mine = { id: string; price: number; status: RedemptionStatus; note: string | null; created_at: string; item_name: string | null; products: { name: string } | null };
  const mine = (mineRes.data ?? []) as unknown as Mine[];
  const tabHref = (k: ProductKind, withAfford = afford) => {
    const params = new URLSearchParams();
    if (k === "single") params.set("tipo", "singles");
    if (withAfford) params.set("alcanza", "1");
    const qs = params.toString();
    return qs ? `/catalogo?${qs}` : "/catalogo";
  };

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
          <Link key={k} href={tabHref(k)} aria-current={k === kind ? "page" : undefined} replace scroll={false}>
            {KIND_LABEL[k]} <span className="note">{count(k)}</span>
          </Link>
        ))}
      </nav>

      {afford && (
        <p className="note affordnote">
          Mostrando solo lo que podés canjear con tus {money(balance)}. <Link href={tabHref(kind, false)}>Ver todo</Link>
        </p>
      )}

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

      <StoreStock
        kind={kind}
        items={storeOfKind}
        failed={!!storeRes.error}
        filter={{ ...filter, max }}
        afford={afford}
        page={page}
        balance={balance}
        loggedIn={!!pid}
      />

      {pausedRes.data === true && !list.length && (
        <section className="card"><p className="empty">El canje de cartas con créditos está pausado por ahora. ¡Volvé pronto!</p></section>
      )}

      {!list.length && !storeOfKind.length && !storeRes.error && pausedRes.data !== true && (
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

type Filter = ReturnType<typeof parseStoreFilter> & { max: number | null };

/** Stock de la tienda de un tipo (singles o sellado), con filtros y páginas. */
function StoreStock({ kind, items, failed, filter, afford, page, balance, loggedIn }: { kind: ProductKind; items: StoreItem[]; failed: boolean; filter: Filter; afford: boolean; page: number; balance: number; loggedIn: boolean }) {
  const title = kind === "single" ? "Cartas de la tienda" : "Sellado de la tienda";
  if (failed) return <section className="card"><h3>{title}</h3><p className="err">No pudimos cargar el stock de la tienda. Probá de nuevo en un rato.</p></section>;
  if (!items.length) return null;
  const options = filterOptions(items);
  const found = filterStoreItems(items, filter);
  const pages = Math.max(1, Math.ceil(found.length / STORE_PAGE_SIZE));
  const current = Math.min(page, pages);
  const shown = found.slice((current - 1) * STORE_PAGE_SIZE, current * STORE_PAGE_SIZE);
  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    if (kind === "single") params.set("tipo", "singles");
    const keys: [string, string][] = [["q", filter.q], ["cat", filter.cat], ["exp", filter.set], ["rareza", filter.rarity], ["idioma", filter.lang]];
    for (const [k, v] of keys) if (v) params.set(k, v);
    if (filter.sort !== "precio-desc") params.set("orden", filter.sort);
    if (afford) params.set("alcanza", "1");
    if (p > 1) params.set("p", String(p));
    return `/catalogo?${params}`;
  };

  return (
    <section className="card">
      <h3>{title} <span className="note">{found.length === items.length ? `${items.length} disponibles` : `${found.length} de ${items.length}`}</span></h3>
      <p className="note">
        {kind === "single" ? "Cartas sueltas del stock del local." : "Productos sellados del stock del local."} 1 crédito = $1. Al canjear queda separado para vos y lo retirás en el local.
      </p>
      <StoreFilters
        kind={kind}
        options={options}
        value={{ q: filter.q, cat: filter.cat, set: filter.set, rarity: filter.rarity, lang: filter.lang, sort: filter.sort, afford }}
        balance={loggedIn ? balance : null}
      />
      {shown.length ? (
        <ul className={kind === "single" ? "products cards" : "products"}>
          {shown.map((i) => (
            <li key={i.id}>
              <div className={kind === "single" ? "pimg cardimg" : "pimg"}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.image_url ? <img src={i.image_url} alt={i.name} loading="lazy" /> : <span aria-hidden="true">{kind === "single" ? "🃏" : "🎁"}</span>}
              </div>
              <div className="pbody">
                <b>{i.name}</b>
                <span className="note" title={kind === "single" ? conditionLabel(i.condition) : undefined}>{storeItemDetail(i)}</span>
                <span className="price">{money(i.price)}</span>
                <span className="note">{i.available === 1 ? "Queda 1" : `Quedan ${i.available}`}</span>
                <RedeemButton id={i.id} name={i.name} price={i.price} canAfford={balance >= i.price} soldOut={false} loggedIn={loggedIn} store />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{afford ? "Con tus créditos todavía no te alcanza para nada de esto. Probá sacando filtros." : "No encontramos nada con esos filtros."}</p>
      )}
      {pages > 1 && (
        <nav className="row pager" aria-label="Páginas">
          {current > 1 && <Link className="btn" href={pageHref(current - 1)}>← Anterior</Link>}
          <span className="note">Página {current} de {pages}</span>
          {current < pages && <Link className="btn" href={pageHref(current + 1)}>Siguiente →</Link>}
        </nav>
      )}
    </section>
  );
}
