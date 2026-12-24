"use client";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { ShareLink } from "@/components/ShareLink";

/** Cartel A4 para imprimir y pegar en el local. El QR lleva a /sumate. */
export function Poster() {
  const [qr, setQr] = useState<{ svg: string; host: string } | null>(null);
  useEffect(() => {
    QRCode.toString(`${location.origin}/sumate`, { type: "svg", margin: 0 }).then((svg) => setQr({ svg, host: location.host }));
  }, []);
  return (
    <>
      <div className="hero noprint">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>Para el local</p>
          <h1>Cartel con QR</h1>
          <p className="note" style={{ margin: "6px 0 0" }}>Imprimilo en A4 y pegalo donde se juega.</p>
        </div>
        <div className="row">
          <button className="pri" onClick={() => window.print()} disabled={!qr}>Imprimir</button>
          <ShareLink path="/sumate" title="Sumate a la liga de Ultimo Turno" label="Compartir link" />
        </div>
      </div>
      <article className="poster">
        <p className="kicker">Liga Ultimo Turno</p>
        <h2>¿Jugaste?<br />Tu historial te espera</h2>
        {qr ? (
          <div className="posterqr" role="img" aria-label="Código QR para crear la cuenta" dangerouslySetInnerHTML={{ __html: qr.svg }} />
        ) : (
          <div className="posterqr" />
        )}
        <p className="lead">Escaneá y creá tu cuenta con tu <b>Player ID</b> de Play! Pokémon.</p>
        <p>Tus fechas jugadas y tus créditos quedan en tu perfil.</p>
        <p className="url">{qr ? `${qr.host}/sumate` : ""}</p>
      </article>
    </>
  );
}
