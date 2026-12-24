import Link from "next/link";

/** Aviso para quien mira resultados sin haber entrado: cómo quedarse con su historial. */
export function ClaimHint() {
  return (
    <aside className="push hint">
      <span className="bi" aria-hidden="true">👋</span>
      <span className="txt">
        <b>¿Jugaste y todavía no tenés cuenta?</b>
        <br />
        <span className="note">Tocá tu nombre en la lista y quedate con tu historial y tus créditos.</span>
      </span>
      <Link className="btn" href="/sumate">Cómo hacerlo</Link>
    </aside>
  );
}
