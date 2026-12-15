"use client";
import { useEffect, useState } from "react";
import { money } from "@/lib/format";
import { FLYER_DEFAULTS, flyerMaxLength, flyerQuery, type FlyerOptions } from "@/lib/flyer";

// Arma el flyer de Instagram de la fecha. Los datos se recuerdan en el navegador para la próxima fecha.

const KEY = "ut-flyer";
const FIELDS: { k: Exclude<keyof FlyerOptions, "proxies">; label: string; hint?: string }[] = [
  { k: "etiqueta", label: "Cartel de arriba", hint: "Vacío pone el día, por ejemplo ¡ESTE VIERNES!" },
  { k: "titulo", label: "Título" },
  { k: "junto", label: "Junto a (opcional)", hint: "Nombre del local o tienda, aparece al lado del logo" },
  { k: "costo", label: "Costo" },
  { k: "lugar", label: "Lugar" },
  { k: "premio1", label: "Premio" },
  { k: "premio2", label: "Premio extra" },
];

export function FlyerMaker({ eventId, defaultTag, fee }: { eventId: string; defaultTag: string; fee: number }) {
  // Si la fecha tiene costo de inscripción cargado, el flyer arranca con ese.
  const feeText = fee > 0 ? money(fee) : null;
  const [o, setO] = useState<FlyerOptions>({ ...FLYER_DEFAULTS, ...(feeText ? { costo: feeText } : {}) });
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee una sola vez al montar
      if (saved) setO({ ...FLYER_DEFAULTS, ...JSON.parse(saved), etiqueta: "", ...(feeText ? { costo: feeText } : {}) });
    } catch {}
  }, [feeText]);

  const base = `/panel/fechas/${eventId}/flyer`;
  const set = <K extends keyof FlyerOptions>(k: K, v: FlyerOptions[K]) => setO((p) => ({ ...p, [k]: v }));
  const generate = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...o, etiqueta: "" }));
    } catch {}
    setShown(flyerQuery(o));
  };

  return (
    <div className="grid">
      <div style={{ display: "grid", gap: 12 }}>
        {FIELDS.map(({ k, label, hint }) => (
          <label key={k}>
            {label}
            <input value={o[k]} maxLength={flyerMaxLength(k)} placeholder={k === "etiqueta" ? defaultTag : undefined} onChange={(e) => set(k, e.target.value)} />
            {hint && <span className="note">{hint}</span>}
          </label>
        ))}
        <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input type="checkbox" checked={o.proxies} onChange={(e) => set("proxies", e.target.checked)} style={{ width: 20, minHeight: 20 }} />
          Se aceptan proxies
        </label>
        <div className="row">
          <button type="button" className="btn pri" onClick={generate}>{shown ? "Actualizar flyer" : "Generar flyer"}</button>
          {shown && <a className="btn" href={`${base}?${shown}&descargar=1`} download>Descargar PNG</a>}
        </div>
        <p className="note">La fecha, la hora del check-in y el costo de inscripción (si lo cargaste) salen de la fecha. Formato historia de Instagram (1080×1920).</p>
      </div>
      <div>
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`${base}?${shown}`} alt="Flyer de la fecha" style={{ width: "100%", maxWidth: 360, aspectRatio: "9 / 16", borderRadius: 14, border: "1px solid var(--line)", display: "block" }} />
        ) : (
          <p className="empty">Completá los datos y tocá Generar flyer para ver la vista previa.</p>
        )}
      </div>
    </div>
  );
}
