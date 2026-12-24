import type { Metadata } from "next";
import Link from "next/link";
import { ShareLink } from "@/components/ShareLink";

export const metadata: Metadata = {
  title: "Sumate a la liga",
  description: "Creá tu cuenta con tu Player ID y quedate con tu historial y tus créditos.",
};

export default function SumatePage() {
  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>Liga Ultimo Turno</p>
          <h1>Quedate con tu historial</h1>
        </div>
      </div>
      <section className="card" style={{ maxWidth: 720 }}>
        <p style={{ marginTop: 0 }}>
          Si ya jugaste una fecha, tus resultados están cargados. Creá tu cuenta con tu Player ID y pasan a ser tuyos,
          junto con tus créditos. También vas a ver tu mesa y reportar resultados desde el celular.
        </p>
        <ol className="steps">
          <li><b>Buscá tu Player ID.</b> Es el número de Play! Pokémon con el que te anotaste en el torneo.</li>
          <li><b>Creá tu cuenta</b> con tu email y ese número.</li>
          <li><b>Listo.</b> Tu perfil aparece con las fechas que ya jugaste.</li>
        </ol>
        <div className="row">
          <Link className="btn pri" href="/login?modo=registro">Crear mi cuenta</Link>
          <Link className="btn" href="/perfil#nombre">Ya tengo cuenta: cargar mi Player ID</Link>
        </div>
      </section>
      <section className="card" style={{ maxWidth: 720 }}>
        <h3>¿Dónde está mi Player ID?</h3>
        <p>
          Entrá a tu cuenta de Pokémon Trainer Central, en pokemon.com: si ya lo vinculaste, aparece debajo de tu nombre.
          Si te lo dieron en el local, pedíselo al organizador.
        </p>
        <p className="note" style={{ marginBottom: 0 }}>
          No lo publiques ni se lo pases a otros: con ese número tu historial se une a una cuenta. En la liga solo lo ven vos y el organizador.
        </p>
      </section>
      <section className="card" style={{ maxWidth: 720 }}>
        <h3>¿No lo encontrás o no coincide?</h3>
        <p>Creá la cuenta igual y avisale al organizador en el local: puede unir tu historial a mano.</p>
        <div className="row"><ShareLink path="/sumate" title="Sumate a la liga de Ultimo Turno" label="Compartir esta página" /></div>
      </section>
    </>
  );
}
