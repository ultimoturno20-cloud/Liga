import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LeagueTag } from "@/components/LeagueTag";
import { UnclosedEvents } from "@/components/UnclosedEvents";
import { getLeague, getLeagueEvents, getUnclosedEvents, requireStaff } from "@/lib/data";
import { fmtDate, fmtTime } from "@/lib/format";
import { updateLeague } from "../../actions";
import { LeagueForm } from "../../LeagueForm";
import { DeleteEvent } from "./DeleteEvent";
import { EventCreator } from "./EventCreator";

export default function PanelLeaguePage({ params }: PageProps<"/panel/ligas/[id]">) {
  return (
    <Suspense fallback={<p className="empty">Cargando liga…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

const ST = { scheduled: "Programada", checkin: "Check-in abierto", running: "En juego", finished: "Terminada" } as const;

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const league = await getLeague(id);
  if (!league) notFound();
  const [events, unclosed] = await Promise.all([getLeagueEvents(id), getUnclosedEvents(id)]);
  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}><Link href="/panel">Panel</Link> · Liga</p>
          <h1 style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>{league.name} <LeagueTag kind={league.kind} /></h1>
        </div>
        <Link className="btn" href={`/ligas/${league.id}`}>Ver como jugador</Link>
      </div>
      <UnclosedEvents events={unclosed} />
      <div className="grid">
        <div>
          <section className="card">
            <h3>Fechas</h3>
            {events.length ? (
              <table>
                <tbody>
                  {events.map((e) => (
                    <tr key={e.id}>
                      <td><Link href={`/panel/fechas/${e.id}`}><b>Fecha {e.number}</b></Link></td>
                      <td>{fmtDate(e.starts_at)} {fmtTime(e.starts_at)}</td>
                      <td><span className={`pill ${e.status === "running" ? "wait" : e.status === "finished" ? "ok" : ""}`}>{ST[e.status]}</span></td>
                      <td className="n">{e.status !== "finished" && <DeleteEvent id={e.id} label={`Fecha ${e.number}`} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="empty">Todavía no hay fechas.</p>}
          </section>
          <section className="card">
            <h3>Nueva fecha</h3>
            <EventCreator leagueId={id} defaultCapacity={events.at(-1)?.capacity ?? league.capacity} defaultFee={events.at(-1)?.entry_fee ?? 0} />
          </section>
          <section className="card">
            <h3>Cierre de temporada</h3>
            <p className="note">
              {league.closed_at ? "La temporada está cerrada y los premios ya se acreditaron." : "Calcula el top 8 de la tabla y acredita los premios a cada puesto."}
            </p>
            <Link href={`/panel/ligas/${id}/temporada`} className="btn">{league.closed_at ? "Ver top 8 final" : "Cerrar temporada"}</Link>
          </section>
        </div>
        <section className="card" style={{ margin: 0 }}>
          <h3>Configuración</h3>
          <LeagueForm league={league} action={updateLeague.bind(null, id)} submit="Guardar cambios" />
        </section>
      </div>
    </>
  );
}
