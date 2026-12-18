"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { KIND_LABEL, productImageUrl, type Product, type ProductKind } from "@/lib/catalog";
import { saveProduct } from "../actions";

/** Achica la foto a 800 px de lado como máximo y la pasa a webp (o jpeg). */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = (t: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, t, 0.85));
  const webp = await blob("image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpg = await blob("image/jpeg");
  if (!jpg) throw new Error("No se pudo procesar la foto");
  return jpg;
}

export function ProductForm({ product, categories, onDone }: { product?: Product; categories: Record<ProductKind, string[]>; onDone?: () => void }) {
  const router = useRouter();
  const [kind, setKind] = useState<ProductKind>(product?.kind ?? "sealed");
  const [image, setImage] = useState(product?.image_path ?? null);
  const [preview, setPreview] = useState(productImageUrl(product?.image_path));
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const pfx = product?.id.slice(0, 8) ?? "new";

  async function pick(file: File) {
    if (!file.type.startsWith("image/")) return setMsg({ text: "Elegí una imagen." });
    setUploading(true);
    setMsg(null);
    try {
      const blob = await shrink(file);
      const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
      const { error } = await createClient().storage.from("products").upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
      if (error) throw new Error(error.message);
      setImage(path);
      setPreview(URL.createObjectURL(blob));
    } catch (e) {
      setMsg({ text: (e as Error).message || "No se pudo subir la foto." });
    } finally {
      setUploading(false);
    }
  }

  return (
    <form
      ref={form}
      className="pform"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const stock = String(f.get("stock") ?? "").trim();
        start(async () => {
          const r = await saveProduct({
            id: product?.id,
            name: String(f.get("name") ?? ""),
            description: String(f.get("description") ?? ""),
            kind,
            category: String(f.get("category") ?? ""),
            price: Number(f.get("price")),
            stock: stock === "" ? null : Number(stock),
            image_path: image,
            active: f.get("active") === "on",
            sort: Number(f.get("sort") ?? 0),
          });
          if (r.error) return setMsg({ text: r.error });
          setMsg({ ok: true, text: product ? "Guardado" : "Producto creado" });
          if (!product) {
            form.current?.reset();
            setImage(null);
            setPreview(null);
            setKind("sealed");
          }
          router.refresh();
          onDone?.();
        });
      }}
    >
      <div className="pimg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview ? <img src={preview} alt="" /> : <span aria-hidden="true">🎁</span>}
      </div>
      <div className="pfields">
        <label>Nombre<input id={`${pfx}-name`} name="name" required minLength={2} maxLength={80} defaultValue={product?.name} /></label>
        <label>
          Tipo
          <select id={`${pfx}-kind`} name="kind" value={kind} onChange={(e) => setKind(e.target.value as ProductKind)}>
            {(Object.keys(KIND_LABEL) as ProductKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </label>
        <label>
          Categoría
          <input id={`${pfx}-category`} name="category" list={`${pfx}-categories`} maxLength={40} defaultValue={product?.category ?? ""} placeholder={categories[kind][0]} />
          <datalist id={`${pfx}-categories`}>{categories[kind].map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label>Precio en créditos ($)<input id={`${pfx}-price`} name="price" type="number" min={1} step={1} required defaultValue={product?.price} /></label>
        <label>Stock (vacío = sin límite)<input id={`${pfx}-stock`} name="stock" type="number" min={0} step={1} defaultValue={product?.stock ?? ""} /></label>
        <label className="wide">Descripción<input id={`${pfx}-description`} name="description" maxLength={400} defaultValue={product?.description ?? ""} /></label>
        <label>Orden<input id={`${pfx}-sort`} name="sort" type="number" step={1} defaultValue={product?.sort ?? 0} /></label>
        <label className="check"><input id={`${pfx}-active`} name="active" type="checkbox" defaultChecked={product?.active ?? true} /> Visible en el catálogo</label>
        <label className="wide">
          Foto
          <input type="file" accept="image/*" disabled={uploading} onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
        </label>
        <div className="row wide" style={{ alignItems: "center" }}>
          <button className="pri" disabled={pending || uploading} style={{ flex: "none", padding: "0 20px" }}>
            {uploading ? "Subiendo foto…" : pending ? "Guardando…" : product ? "Guardar cambios" : "Agregar producto"}
          </button>
          {image && <button type="button" onClick={() => { setImage(null); setPreview(null); }} style={{ flex: "none" }}>Quitar foto</button>}
          {msg && <span className={msg.ok ? "okmsg" : "err"} role="status">{msg.text}</span>}
        </div>
      </div>
    </form>
  );
}
