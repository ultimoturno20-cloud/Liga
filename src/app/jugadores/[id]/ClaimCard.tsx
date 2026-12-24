import Link from "next/link";
import { ShareLink } from "@/components/ShareLink";
import { claimResultPath, claimSignupPath } from "@/lib/claim";

type Props = {
  playerId: string;
  name: string;
  hasAccount: boolean;
  viewer: "guest" | "player" | "staff";
  isMe: boolean;
  /** Vuelve de crear la cuenta o de entrar para reclamar este perfil. */
  returning: boolean;
};

/** «¿Sos vos?» en el perfil de un jugador sin cuenta, y el aviso de cómo salió al volver del registro. */
export function ClaimCard({ playerId, name, hasAccount, viewer, isMe, returning }: Props) {
  if (isMe)
    return returning ? (
      <section className="card claim" role="status">
        <h3>¡Listo! Este perfil ya es tuyo</h3>
        <p className="note">Tu historial, tus insignias y tus créditos quedaron en tu cuenta.</p>
      </section>
    ) : null;
  if (hasAccount) return null;

  if (viewer === "staff")
    return (
      <section className="card claim">
        <h3>{name} todavía no tiene cuenta</h3>
        <p className="note">Pasale este link: abre este perfil y le explica cómo crear la cuenta y quedarse con su historial.</p>
        <div className="row"><ShareLink path={`/jugadores/${playerId}`} title={`Tu perfil en la liga: ${name}`} label="Compartir su perfil" primary /></div>
      </section>
    );

  if (viewer === "player")
    return (
      <section className="card claim">
        <h3>{returning ? "Este perfil todavía no quedó unido a tu cuenta" : "¿Sos vos?"}</h3>
        <p className="note">
          Se une cuando tu cuenta tiene el mismo Player ID con el que te anotaron en el torneo. Revisalo en Editar perfil.
          Si está bien y no se une, avisale al organizador y lo une desde el Panel.
        </p>
        <div className="row"><Link className="btn pri" href="/perfil#nombre">Revisar mi Player ID</Link></div>
      </section>
    );

  return (
    <section className="card claim">
      <h3>¿Sos vos, {name}?</h3>
      <p className="note">
        Creá tu cuenta con tu Player ID de Play! Pokémon y este perfil pasa a ser tuyo, con las fechas que ya jugaste y tus créditos.
      </p>
      <div className="row">
        <Link className="btn pri" href={claimSignupPath(playerId)}>Sí, crear mi cuenta</Link>
        <Link className="btn" href={`/login?next=${encodeURIComponent(claimResultPath(playerId))}`}>Ya tengo cuenta</Link>
        <Link className="btn" href="/sumate">¿Qué es el Player ID?</Link>
      </div>
    </section>
  );
}
