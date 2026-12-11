"use client";
import { useState } from "react";

/** Comparte la imagen del top 8 (en el celular abre WhatsApp o Instagram) o la descarga. */
export function ShareTop8({ eventId, title }: { eventId: string; title: string }) {
  const [busy, setBusy] = useState(false);
  const url = `/compartir/${eventId}/top8`;
  async function share() {
    setBusy(true);
    try {
      const blob = await fetch(url).then((r) => {
        if (!r.ok) throw new Error();
        return r.blob();
      });
      const file = new File([blob], "top8.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "top8.png";
        a.click();
        URL.revokeObjectURL(a.href);
      }
    } catch {
      // El usuario canceló o falló la descarga: abrimos la imagen.
      window.open(url, "_blank");
    } finally {
      setBusy(false);
    }
  }
  return (
    <button className="btn pri" onClick={share} disabled={busy}>
      {busy ? "Preparando…" : "Compartir top 8"}
    </button>
  );
}
