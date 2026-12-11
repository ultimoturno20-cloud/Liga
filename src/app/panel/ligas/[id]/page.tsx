import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LeagueTag } from "@/components/LeagueTag";
import { getLeague, getLeagueEvents, requireStaff } from "@/lib/data";
import { fmtDate, fmtTime } from "@/lib/format";
import { createEvent, updateLeague } from "../../actions";
import { LeagueForm } from "../../LeagueForm";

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
  const events = await getLeagueEvents(id);
  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}><Link href="/panel">Panel</Link> · Liga</p>
          <h1 style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>{league.name} <LeagueTag kind={league.kind} /></h1>
        </div>
      </div>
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
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="empty">Todavía no hay fechas.</p>}
          </section>
          <section className="card">
            <h3>Nueva fecha</h3>
            <form action={createEvent.bind(null, id)} className="form">
              <label>Día y hora<input id="starts_at" name="starts_at" type="datetime-local" required /></label>
              <label>Minutos por ronda<input id="round_minutes" name="round_minutes" type="number" min={10} defaultValue={50} /></label>
              <button className="pri">Crear fecha</button>
            </form>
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
