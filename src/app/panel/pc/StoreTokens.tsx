"use client";
import { useState, useTransition } from "react";
import { createStoreToken, revokeStoreToken } from "../actions";

export function NewStoreToken() {
  const [pending, start] = useTransition();
  const [label, setLabel] = useState("PC del local");
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (token) {
    return (
      <div style={{ display: "grid", gap: 10 }}>
        <p className="note" style={{ margin: 0 }}>
          Copiá este código y pegalo en el programa. <b>No se vuelve a mostrar</b>: si lo perdés, generá otro.
        </p>
        <code id="store-token" style={{ wordBreak: "break-all", padding: 10, borderRadius: 8, background: "var(--panel-2, #0002)" }}>{token}</code>
        <div className="row">
          <button
            className="pri"
            onClick={async () => {
              await navigator.clipboard.writeText(token).catch(() => {});
              setCopied(true);
            }}
          >
            {copied ? "¡Copiado!" : "Copiar código"}
          </button>
          <button onClick={() => { setToken(null); setCopied(false); }}>Listo</button>
        </div>
      </div>
    );
  }
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await createStoreToken(label);
          if ("error" in r) setError(r.error ?? "No se pudo crear");
          else setToken(r.token);
        });
      }}
    >
      <label>Nombre de la PC<input id="token-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} required /></label>
      <button className="pri" disabled={pending}>{pending ? "Generando…" : "Generar código"}</button>
      {error && <p className="note">{error}</p>}
    </form>
  );
}

export function RevokeButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} onClick={() => start(async () => void (await revokeStoreToken(id)))}>
      {pending ? "…" : "Revocar"}
    </button>
  );
}
