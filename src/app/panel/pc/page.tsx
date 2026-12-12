import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireStaff } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { NewStoreToken, RevokeButton } from "./StoreTokens";

export const metadata: Metadata = { title: "PC del local" };

const DOWNLOAD = "/descargas/UltimoTurno-TOM.exe";

export default function StorePcPage() {
  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>Panel del organizador</p>
          <h1>PC del local</h1>
        </div>
        <Link className="btn" href="/panel">Volver al panel</Link>
      </div>
      <div className="grid">
        <section className="card" style={{ margin: 0 }}>
          <h3>Subida automática desde TOM</h3>
          <p>
            Un programita para la PC donde corre TOM. Cada vez que TOM guarda el torneo, sube el archivo solo
            a la fecha de hoy de la liga Local: rondas, emparejamientos y resultados aparecen en la web sin tocar nada.
            Solo lee el archivo, nunca lo modifica.
          </p>
          <ol>
            <li>Descargá el programa en la PC del local y abrilo (doble clic). Si Windows avisa, tocá <i>Más información → Ejecutar de todas formas</i>.</li>
            <li>Generá un código acá al lado y pegalo cuando el programa lo pida.</li>
            <li>Indicá la carpeta donde TOM guarda los torneos (o Enter para usar Documentos).</li>
            <li>Los viernes: creá la fecha en el Panel, abrí el programa y usá TOM como siempre.</li>
          </ol>
          <a className="btn pri" href={DOWNLOAD} download>Descargar para Windows</a>
        </section>
        <Suspense fallback={<section className="card" style={{ margin: 0 }}><p className="empty">Cargando…</p></section>}>
          <Tokens />
        </Suspense>
      </div>
    </>
  );
}

async function Tokens() {
  await requireStaff();
  const supabase = await createClient();
  const { data: tokens } = await supabase
    .from("store_tokens")
    .select("id, label, created_at, last_used_at, revoked_at")
    .order("created_at", { ascending: false });
  const active = (tokens ?? []).filter((t) => !t.revoked_at);
  return (
    <section className="card" style={{ margin: 0 }}>
      <h3>Códigos de la PC</h3>
      <NewStoreToken />
      {active.length ? (
        <table style={{ marginTop: 16 }}>
          <tbody>
            {active.map((t) => (
              <tr key={t.id}>
                <td>
                  <b>{t.label}</b>
                  <div className="note">Creado {fmtDate(t.created_at)} · {t.last_used_at ? `último uso ${fmtDate(t.last_used_at)}` : "sin usar todavía"}</div>
                </td>
                <td style={{ textAlign: "right" }}><RevokeButton id={t.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="empty">Todavía no hay códigos activos.</p>}
    </section>
  );
}
