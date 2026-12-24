"use client";
import { useState } from "react";

/** Comparte un link de la web (en el celular abre WhatsApp y demás) o lo copia. */
export function ShareLink({ path, title, label, primary }: { path: string; title: string; label: string; primary?: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  async function share() {
    const url = `${location.origin}${path}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMsg("Link copiado");
    } catch {
      setMsg(url);
    }
  }
  return (
    <>
      <button className={primary ? "pri" : undefined} onClick={share}>{label}</button>
      {msg && <span className="okmsg" role="status" style={{ alignSelf: "center", overflowWrap: "anywhere" }}>{msg}</span>}
    </>
  );
}
