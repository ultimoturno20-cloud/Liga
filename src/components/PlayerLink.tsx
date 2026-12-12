import Link from "next/link";

/** Nombre de jugador que lleva a su perfil. */
export function PlayerLink({ id, name }: { id: string; name: string }) {
  return (
    <Link href={`/jugadores/${id}`} className="plink">
      {name}
    </Link>
  );
}
