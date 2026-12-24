import Link from "next/link";
import { fmtDate } from "@/lib/format";

/** Aviso del Panel: fechas que ya se jugaron y nadie cerró. */
export function UnclosedEvents({ events }: { events: { id: string; number: number; startsAt: string; league: string }[] }) {
  if (!events.length) return null;
  return (
    <section className="card notice" style={{ marginBottom: 20 }}>
      <h3>{events.length === 1 ? "Hay una fecha jugada sin cerrar" : `Hay ${events.length} fechas jugadas sin cerrar`}</h3>
      <p className="note">Una fecha suma a la tabla y reparte créditos recién cuando se cierra.</p>
      <div className="row">
        {events.map((e) => (
          <Link key={e.id} className="btn" href={`/panel/fechas/${e.id}`}>
            {e.league}, fecha {e.number} ({fmtDate(e.startsAt)})
          </Link>
        ))}
      </div>
    </section>
  );
}
