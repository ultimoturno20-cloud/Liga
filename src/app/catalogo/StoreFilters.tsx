"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { money } from "@/lib/format";
import { SORT_LABEL, languageLabel, type ProductKind, type StoreSort } from "@/lib/catalog";

type Option = { value: string; n: number };
type Value = { q: string; cat: string; set: string; rarity: string; lang: string; sort: StoreSort; afford: boolean };

/** Buscador y filtros del stock de la tienda. Cada cambio actualiza la URL (se puede compartir o volver atrás). */
export function StoreFilters({ kind, options, value, balance }: {
  kind: ProductKind;
  options: { cats: Option[]; sets: Option[]; rarities: Option[]; langs: Option[] };
  value: Value;
  /** Saldo del jugador; null si no entró con su cuenta. */
  balance: number | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(value.q);
  const [open, setOpen] = useState(Boolean(value.set || value.rarity || value.lang || value.sort !== "precio-desc"));

  const go = (patch: Partial<Value>) => {
    const v = { ...value, q, ...patch };
    const params = new URLSearchParams();
    if (kind === "single") params.set("tipo", "singles");
    const keys: [string, string][] = [["q", v.q.trim()], ["cat", v.cat], ["exp", v.set], ["rareza", v.rarity], ["idioma", v.lang]];
    for (const [k, val] of keys) if (val) params.set(k, val);
    if (v.sort !== "precio-desc") params.set("orden", v.sort);
    if (v.afford) params.set("alcanza", "1");
    start(() => router.replace(`/catalogo?${params}`, { scroll: false }));
  };
  const active = Boolean(value.q || value.cat || value.set || value.rarity || value.lang || value.sort !== "precio-desc");
  const sel = (label: string, current: string, list: Option[], key: keyof Value, fmt: (s: string) => string = (s) => s) =>
    list.length > 1 || current ? (
      <label>
        <span className="lbl">{label}</span>
        <select value={current} onChange={(e) => go({ [key]: e.target.value })}>
          <option value="">Todas</option>
          {list.map((o) => <option key={o.value} value={o.value}>{fmt(o.value)} ({o.n})</option>)}
        </select>
      </label>
    ) : null;

  return (
    <div className={`storefilters${pending ? " busy" : ""}`}>
      <form className="row storesearch" onSubmit={(e) => { e.preventDefault(); go({}); }}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={kind === "single" ? "Buscar carta o expansión" : "Buscar producto"} aria-label="Buscar" />
        <button className="pri">Buscar</button>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Filtros</button>
      </form>

      {balance !== null && (
        <label className="afford">
          <input type="checkbox" checked={value.afford} onChange={(e) => go({ afford: e.target.checked })} />
          <span>Solo lo que me alcanza con mis {money(balance)}</span>
        </label>
      )}

      {options.cats.length > 1 && (
        <div className="chips storecats">
          <button type="button" aria-pressed={!value.cat} onClick={() => go({ cat: "" })}>Todas</button>
          {options.cats.map((c) => (
            <button type="button" key={c.value} aria-pressed={c.value === value.cat} onClick={() => go({ cat: c.value })}>{c.value}</button>
          ))}
        </div>
      )}

      {open && (
        <div className="filtergrid">
          {sel("Expansión", value.set, options.sets, "set")}
          {kind === "single" && sel("Rareza", value.rarity, options.rarities, "rarity")}
          {sel("Idioma", value.lang, options.langs, "lang", languageLabel)}
          <label>
            <span className="lbl">Ordenar por</span>
            <select value={value.sort} onChange={(e) => go({ sort: e.target.value as StoreSort })}>
              {(Object.keys(SORT_LABEL) as StoreSort[]).map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
            </select>
          </label>
        </div>
      )}

      {active && (
        <button type="button" className="linkbtn" onClick={() => { setQ(""); go({ q: "", cat: "", set: "", rarity: "", lang: "", sort: "precio-desc" }); }}>
          Limpiar filtros
        </button>
      )}
    </div>
  );
}
