import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/data";
import { fmtDateShort, money } from "@/lib/format";
import { KIND_LABEL, PRODUCT_COLS, REDEMPTION_LABEL, productImageUrl, type Product, type ProductKind, type RedemptionStatus } from "@/lib/catalog";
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
  const tipo = (await searchParams).tipo;
  const kind: ProductKind = tipo === "singles" ? "single" : "sealed";
  const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);
  const pid = user?.playerId ?? null;
  const [{ data: products }, balanceRes, mineRes] = await Promise.all([
    supabase.from("products").select(PRODUCT_COLS).eq("active", true).order("sort").order("name"),
    pid ? supabase.from("credit_transactions").select("amount").eq("player_id", pid) : Promise.resolve({ data: [] as { amount: number }[] }),
    pid
      ? supabase.from("redemptions").select("id, price, status, note, created_at, products(name)").eq("player_id", pid).order("created_at", { ascending: false }).limit(20)
      : Promise.resolve({ data: [] }),
  ]);
  const balance = (balanceRes.data ?? []).reduce((s, t) => s + t.amount, 0);
  const all = (products ?? []) as Product[];
  const count = (k: ProductKind) => all.filter((p) => p.kind === k).length;
  const list = all.filter((p) => p.kind === kind);
  const cats = [...new Set(list.map((p) => p.category))];
  type Mine = { id: string; price: number; status: RedemptionStatus; note: string | null; created_at: string; products: { name: string } | null };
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

      {list.length ? (
        cats.map((c) => (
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
        ))
      ) : (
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
                  <td><b>{r.products?.name}</b><div className="note">{REDEMPTION_LABEL[r.status]}{r.note ? ` · ${r.note}` : ""}</div></td>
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
