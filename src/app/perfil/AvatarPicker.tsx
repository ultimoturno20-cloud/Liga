"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { createClient } from "@/lib/supabase/client";
import { setAvatar } from "../actions";

const SIZE = 256;

/** Recorta la imagen al centro en un cuadrado de 256 px y la comprime. */
async function toSquare(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bmp.close();
  const blob = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.85));
  // Safari viejo no exporta webp: en ese caso devuelve png y usamos jpeg.
  const webp = await blob("image/webp");
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await blob("image/jpeg");
  if (!jpeg) throw new Error("No se pudo procesar la imagen");
  return jpeg;
}

export function AvatarPicker({ userId, name, url }: { userId: string; name: string; url: string | null }) {
  const [preview, setPreview] = useState(url);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  async function pick(file: File) {
    setErr("");
    if (!file.type.startsWith("image/")) return setErr("Elegí una imagen");
    if (file.size > 15 * 1024 * 1024) return setErr("La imagen es muy pesada (máximo 15 MB)");
    setBusy(true);
    try {
      const blob = await toSquare(file);
      const ext = blob.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/${Date.now()}.${ext}`;
      const { error } = await createClient().storage.from("avatars").upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
      if (error) throw new Error(error.message);
      const r = await setAvatar(path);
      if (r.error) throw new Error(r.error);
      setPreview(URL.createObjectURL(blob));
      router.refresh();
    } catch (e) {
      setErr((e as Error).message || "No se pudo subir la imagen");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    const r = await setAvatar(null);
    setBusy(false);
    if (r.error) return setErr(r.error);
    setPreview(null);
    router.refresh();
  }

  return (
    <div className="avpick">
      <Avatar name={name} url={preview} size={88} className="big" />
      <div style={{ display: "grid", gap: 8 }}>
        <div className="row">
          <button type="button" className="pri" disabled={busy} onClick={() => input.current?.click()} style={{ flex: "none", padding: "0 16px" }}>
            {busy ? "Subiendo…" : preview ? "Cambiar foto" : "Subir foto"}
          </button>
          {preview && <button type="button" disabled={busy} onClick={remove} style={{ flex: "none", padding: "0 16px" }}>Quitar</button>}
        </div>
        <span className="note">Se recorta en cuadrado. JPG, PNG o la que tengas en el celular.</span>
        {err && <span className="err">{err}</span>}
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
    </div>
  );
}
